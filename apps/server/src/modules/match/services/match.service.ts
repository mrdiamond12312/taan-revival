import { randomInt } from 'node:crypto';

import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import {
  ABILITY,
  AFTERMATH,
  applyAction,
  applyGhostAction,
  CHARGE_PAUSE,
  chooseGhostActions,
  createMatch,
  findChange,
  getBasePay,
  getReward,
  hasMedal,
  introduce,
  KILL_SCENE,
  MEDALS,
  rememberShot,
  removePlayer,
  sumAbility,
  TActionResult,
  TLiveMatch,
  TMapScene,
  TMatchAction,
  TMatchChange,
  TMatchEvent,
  TMatchPlayer,
  TMatchState,
  TReward,
  TRoom,
  TSoulBonus,
  TTerrain,
  TURN_DURATION,
  WALK_SPEED,
} from '@taan/game';
import { Subject } from 'rxjs';

import { MatchRepository, TProgress } from '@/modules/match/repositories/match.repository';
import { BotBrainService, TBot } from '@/modules/match/services/bot-brain.service';
import { ResultCardService } from '@/modules/match/services/result-card.service';

type TRunningMatch = {
  state: TMatchState;
  /** What the players know: the state and the version last sent to them. */
  sent: TMatchState;
  version: number;
  /** Steps of a player that the others have not been sent yet, and what they know meanwhile. */
  held?: { walkerId: string; state: TMatchState; version: number; events: TMatchEvent[] };
  heldTimer?: NodeJS.Timeout;
  terrain: TTerrain;
  players: TMatchPlayer[];
  bots: Map<string, TBot>;
  startedAt: Date;
  turnTime: number;
  turnEndsAt: number;
  turnTimer?: NodeJS.Timeout;
  /** How much longer this turn's time may stand still. */
  pauseLeft: number;
  chargingSince?: number;
  /** Everyone's last shot, from where it stood, by id: the ghosts of bots expect another like it. */
  shotPaths: Map<string, { x: number; y: number }[]>;
  /** How many percent those have who still load it, by id. Until nobody does, no turn begins. */
  loading: Map<string, number>;
};

type TMatchUpdate = Omit<TMatchChange, 'events'> & {
  roomId: string;
  isOver: boolean;
  events: TMatchEvent[];
  /** The only player it is for, or the only one it is not for. */
  to?: string;
  except?: string;
};
type TClock = { roomId: string; turn: number; turnEndsIn: number; isStopped: boolean };

/**
 * Milliseconds a bot waits once everyone has seen the last turn, after its items, between two of them,
 * and after a walk. After the items it is long enough to see what was used.
 */
export const BOT_DELAY = { turn: 3000, item: 1800, between: 250, walk: 600 };
/** Of a short turn a bot waits only this share before it does something: a guess. */
const BOT_WAIT_SHARE = 0.25;
/** To think again when something changed meanwhile, out of its turn. */
const BOT_SECOND_THOUGHT = 1000;
const getBotDelay = (turnTime: number): number =>
  Math.min(BOT_DELAY.turn, turnTime * BOT_WAIT_SHARE);

/** As it sees the match: with no more stamina than it can walk off before its time is up. */
const limitWalk = (state: TMatchState, turnTime: number): TMatchState => {
  const left = turnTime - getBotDelay(turnTime) - BOT_DELAY.item - BOT_DELAY.walk;
  const reach = Math.floor((left / 1000) * WALK_SPEED);
  return {
    ...state,
    characters: state.characters.map((c) =>
      c.id === state.activeId ? { ...c, stamina: Math.min(c.stamina, reach) } : c,
    ),
  };
};
/**
 * For so long the steps of a walk wait for each other on their way to those who only watch, as a
 * message to each of them costs the server more than anything else it does. Three steps.
 */
export const WALK_HOLD = 360;

/** What comes after events that take until `at`. Steps become one walk. */
const append = (events: TMatchEvent[], next: TMatchEvent[]): TMatchEvent[] => {
  const at = endOf(events);
  const last = events.at(-1);
  const [first] = next;
  if (last?.type === 'walk' && first?.type === 'walk' && last.id === first.id) {
    const path = [...last.path, ...first.path.slice(1)];
    const walk = { ...last, path, duration: last.duration + first.duration };
    return [...events.slice(0, -1), walk, ...next.slice(1).map((e) => ({ ...e, at: e.at + at }))];
  }
  return [...events, ...next.map((e) => ({ ...e, at: e.at + at }))];
};

/** What a bot does in one go. */
const QUICK_ACTIONS = new Set<TMatchAction['type']>(['use', 'special', 'drop']);

/**
 * Only for a page that is stuck: a first load on a slow line takes over a minute. Whoever lost the
 * connection is out sooner.
 */
export const LOADING_LIMIT = 180_000;

const sleep = (wait: number) => new Promise<void>((resolve) => setTimeout(resolve, wait));

/** What a bot has to think again about, should it change meanwhile: ghosts drifting by are not. */
const describeScene = ({ characters }: TMatchState): string =>
  JSON.stringify(
    characters.map(({ id, x, y, health, usedItems }) => [id, x, y, health, usedItems]),
  );

const endOf = (events: TMatchEvent[]): number =>
  Math.max(0, ...events.map((e) => e.at + ('duration' in e ? e.duration : 0)));

/** How long the client takes to show the events. */
const playbackOf = (events: TMatchEvent[], { characters }: TMatchState): number => {
  const kills = events.filter(
    (e) => e.type === 'death' && characters.some(({ id, monsterId }) => id === e.id && !monsterId),
  );
  const aftermath = events.some(({ type }) => type === 'explode') ? AFTERMATH : 0;
  return endOf(events) + aftermath + kills.length * KILL_SCENE.duration * (1 - KILL_SCENE.speed);
};

const toLive = ({ state, version, turnEndsAt, loading }: TRunningMatch): TLiveMatch => ({
  state,
  version,
  isLoading: loading.size > 0 && !state.winner,
  loading: Object.fromEntries(loading),
  turnEndsIn: state.winner ? 0 : Math.max(0, turnEndsAt - Date.now()),
});

/** The running matches, in memory, by the id of their room. */
@Injectable()
export class MatchService implements OnModuleDestroy {
  /** Whatever happened, whether a player, a clock or someone leaving caused it. */
  readonly updates = new Subject<TMatchUpdate>();
  /** Whenever the time of a turn stops or goes on. */
  readonly clocks = new Subject<TClock>();
  /** Whenever someone has loaded more of a match. */
  readonly loadings = new Subject<{ roomId: string; id: string; percent: number | null }>();
  /** What those a match has paid have now. */
  readonly payments = new Subject<TProgress[]>();
  /** Every match that came to its end, once it is saved. */
  readonly finished = new Subject<TMatchState>();

  private readonly logger = new Logger(MatchService.name);
  private readonly matches = new Map<string, TRunningMatch>();

  constructor(
    private readonly matchRepository: MatchRepository,
    private readonly resultCards: ResultCardService,
    private readonly botBrain: BotBrainService,
  ) {}

  onModuleDestroy(): void {
    for (const { turnTimer, heldTimer } of this.matches.values()) {
      clearTimeout(turnTimer);
      clearTimeout(heldTimer);
    }
  }

  find(roomId: string): TLiveMatch | undefined {
    const match = this.matches.get(roomId);
    return match && toLive(match);
  }

  start(
    room: TRoom,
    { id: mapId, spawns }: TMapScene,
    terrain: TTerrain,
    friendships: [string, string][] = [],
    soulBonuses: Record<string, TSoulBonus> = {},
  ): TLiveMatch {
    const players = room.players.map(
      ({ id, name, team, weaponId, outfit, dyes, sex, level, exp, abilities }) => ({
        id,
        name,
        team,
        weaponId,
        outfit,
        dyes,
        sex,
        level,
        exp,
        abilities,
      }),
    );
    const host = room.players.find(({ id }) => id === room.hostId);
    this.resultCards.close(room.id);
    const state = createMatch({
      mode: room.mode,
      volunteers: room.volunteers,
      mission:
        room.mode === 'mission'
          ? { missionId: room.mapId, difficulty: room.difficulty }
          : undefined,
      mapId,
      seed: randomInt(2 ** 32),
      terrain,
      spawns,
      players,
      isSuper: sumAbility(host?.abilities ?? [], ABILITY.superRoom) > 0,
      friendships,
      soulBonuses,
    });
    const bots = new Map(
      room.players.flatMap(({ id, botLevel, botTrait }) =>
        botLevel ? [[id, { level: botLevel, trait: botTrait }] as const] : [],
      ),
    );
    const match: TRunningMatch = {
      state,
      sent: state,
      // Drawn, so that nobody who missed the start of a match takes its updates for the last one's.
      version: randomInt(2 ** 32),
      terrain,
      players,
      bots,
      startedAt: new Date(),
      turnTime: room.turnTime,
      turnEndsAt: 0,
      pauseLeft: 0,
      shotPaths: new Map(),
      loading: new Map(room.players.filter(({ id }) => !bots.has(id)).map(({ id }) => [id, 0])),
    };
    this.matches.set(room.id, match);
    match.turnTimer = setTimeout(() => {
      this.begin(room.id, match);
    }, LOADING_LIMIT);
    return toLive(match);
  }

  setLoaded(roomId: string, userId: string, percent: number): void {
    const { loading } = this.getMatch(roomId);
    if (!loading.has(userId) || loading.get(userId) === percent) return;
    loading.set(userId, percent);
    this.loadings.next({ roomId, id: userId, percent });
  }

  finishLoading(roomId: string, userId: string): void {
    const match = this.getMatch(roomId);
    if (!match.loading.delete(userId)) return;
    if (match.loading.size === 0) this.begin(roomId, match);
    else this.loadings.next({ roomId, id: userId, percent: null });
  }

  act(roomId: string, userId: string, action: TMatchAction): void {
    const match = this.getBegunMatch(roomId);
    const { state, terrain } = match;
    const result =
      state.activeId === userId
        ? applyAction(state, terrain, action)
        : applyGhostAction(state, terrain, userId, action);
    this.apply(roomId, match, result);
  }

  /** The time of the turn stands still while its player charges a shot. */
  charge(roomId: string, userId: string, isCharging: boolean): void {
    const match = this.getBegunMatch(roomId);
    if (match.state.activeId !== userId) throw new WsException('It is not your turn');
    if (isCharging === (match.chargingSince !== undefined)) return;
    const now = Date.now();
    const turnEndsIn = Math.max(0, match.turnEndsAt - now);
    if (isCharging) {
      match.chargingSince = now;
      match.turnEndsAt += match.pauseLeft;
    } else {
      // Nobody gets more time by starting over and over.
      const unused = Math.max(0, match.pauseLeft - (now - (match.chargingSince ?? now)));
      match.chargingSince = undefined;
      match.turnEndsAt -= unused;
      match.pauseLeft = unused;
    }
    this.waitForPlayer(roomId, match, Math.max(0, match.turnEndsAt - now));
    this.clocks.next({
      roomId,
      turn: match.state.turn,
      turnEndsIn: isCharging ? turnEndsIn : Math.max(0, match.turnEndsAt - now),
      isStopped: isCharging,
    });
  }

  remove(roomId: string, userId: string): void {
    const match = this.getMatch(roomId);
    const result = removePlayer(match.state, match.terrain, userId);
    // Refused for someone who is out already, who may leave all the same.
    if (result.ok) this.apply(roomId, match, result);
    // They may be the last one the others waited for.
    if (this.matches.get(roomId) === match) this.finishLoading(roomId, userId);
  }

  /** Nobody is left to see how it ends. */
  abandon(roomId: string): void {
    clearTimeout(this.matches.get(roomId)?.turnTimer);
    clearTimeout(this.matches.get(roomId)?.heldTimer);
    this.matches.delete(roomId);
  }

  private getMatch(roomId: string): TRunningMatch {
    const match = this.matches.get(roomId);
    if (!match) throw new WsException('No match is running');
    return match;
  }

  private getBegunMatch(roomId: string): TRunningMatch {
    const match = this.getMatch(roomId);
    if (match.loading.size > 0) throw new WsException('Not everyone has loaded the match yet');
    return match;
  }

  /** The first turn, for everyone at once, after a look at each character. */
  private begin(roomId: string, match: TRunningMatch): void {
    match.loading.clear();
    const events = [introduce(match.state)];
    this.startTurn(roomId, match, playbackOf(events, match.state));
    this.send(roomId, match, events);
  }

  private send(roomId: string, match: TRunningMatch, events: TMatchEvent[]): void {
    const { sent: state, version } = match;
    match.sent = match.state;
    match.version++;
    const { activeId } = state;
    const isStep = events.length > 0 && events.every(({ type }) => type === 'walk');
    if (isStep && !match.bots.has(activeId)) {
      if (!match.held) {
        match.held = { walkerId: activeId, state, version, events: [] };
        match.heldTimer = setTimeout(() => {
          this.release(roomId, match);
        }, WALK_HOLD);
      }
    }
    const { held } = match;
    // Whoever walks has shown each step already, and compares it with the answer.
    this.publish(roomId, match, { state, version, events }, held && { to: held.walkerId });
    if (!held) return;
    held.events = append(held.events, events);
    if (!isStep) this.release(roomId, match);
  }

  /** Sends those who watch what was held back. */
  private release(roomId: string, match: TRunningMatch): void {
    const { held } = match;
    clearTimeout(match.heldTimer);
    match.held = undefined;
    if (held) this.publish(roomId, match, held, { except: held.walkerId });
  }

  private publish(
    roomId: string,
    match: TRunningMatch,
    before: { state: TMatchState; version: number; events: TMatchEvent[] },
    whom?: Pick<TMatchUpdate, 'to' | 'except'>,
  ): void {
    const change = findChange(before.state, match.sent);
    const { version, turnEndsIn, isLoading, state } = toLive(match);
    this.updates.next({
      roomId,
      ...whom,
      isOver: state.winner !== undefined,
      since: before.version,
      version,
      change,
      events: before.events,
      turnEndsIn,
      isLoading,
    });
  }

  private apply(roomId: string, match: TRunningMatch, result: TActionResult): void {
    if (!result.ok) throw new WsException(result.reason);

    const { state } = result;
    const isNewTurn = state.turn !== match.state.turn;
    const { events } = result;
    const shooter = match.state.characters.find(({ id }) => id === match.state.activeId);
    const missile = events.find(({ type }) => type === 'missile');
    if (shooter && missile?.type === 'missile') {
      const path = missile.path.map(({ x, y }) => ({ x: x - shooter.x, y: y - shooter.y }));
      match.shotPaths.set(shooter.id, path);
    }
    match.state = state;
    if (state.winner) {
      const basePay = this.finish(roomId, match, String(state.winner));
      this.resultCards.open(roomId, basePay, state, playbackOf(events, state));
    }
    if (isNewTurn && !state.winner) {
      const playback = playbackOf(events, state);
      this.playBotGhosts(roomId, match, playback);
      this.startTurn(roomId, match, playback);
    }

    this.send(roomId, match, events);
  }

  /** What bots without the turn do as one begins. It shows once everyone has seen the last turn. */
  private playBotGhosts(roomId: string, match: TRunningMatch, playback: number): void {
    const active = match.state.characters.find(({ id }) => id === match.state.activeId);
    const { width, height } = match.terrain;
    const path = active ? (match.shotPaths.get(active.id) ?? []) : [];
    const shotPath = path
      .map(({ x, y }) => ({ x: x + (active?.x ?? 0), y: y + (active?.y ?? 0) }))
      .filter(({ x, y }) => x >= 0 && x <= width && y >= 0 && y <= height);
    const events = [...match.bots.keys()].flatMap((id) =>
      chooseGhostActions(match.state, id, shotPath).flatMap((action) => {
        const result = applyGhostAction(match.state, match.terrain, id, action);
        if (!result.ok) return [];
        match.state = result.state;
        return result.events;
      }),
    );
    if (events.length === 0) return;
    const { turn } = match.state;
    setTimeout(() => {
      if (this.matches.get(roomId) !== match || match.state.turn !== turn) return;
      this.send(roomId, match, events);
    }, playback);
  }

  private startTurn(roomId: string, match: TRunningMatch, playback: number): void {
    // Someone left on their turn meanwhile: `begin` starts the next one.
    if (match.loading.size > 0) return;
    const wait = playback + match.turnTime;
    clearTimeout(match.turnTimer);
    match.turnEndsAt = Date.now() + wait;
    match.pauseLeft = CHARGE_PAUSE;
    match.chargingSince = undefined;
    if (match.bots.has(match.state.activeId)) {
      void this.playBot(roomId, match, playback + getBotDelay(match.turnTime));
      return;
    }
    this.waitForPlayer(roomId, match, wait);
  }

  private waitForPlayer(roomId: string, match: TRunningMatch, wait: number): void {
    clearTimeout(match.turnTimer);
    match.turnTimer = setTimeout(() => {
      this.pass(roomId, match);
    }, wait);
  }

  private pass(roomId: string, match: TRunningMatch): void {
    try {
      this.apply(roomId, match, applyAction(match.state, match.terrain, { type: 'pass' }));
    } catch (error) {
      // Thrown from a timer, it would end the process and every other match.
      this.logger.error(error);
    }
  }

  /** It thinks while everyone still watches the last turn, then does all of it without a second thought. */
  private async playBot(roomId: string, match: TRunningMatch, wait: number): Promise<void> {
    const { turn, activeId } = match.state;
    const bot = match.bots.get(activeId);
    // Someone may leave, or the match end, while it thinks.
    const isItsTurn = () =>
      this.matches.get(roomId) === match && match.state.turn === turn && !match.state.winner;
    // In case it never answers.
    this.waitForPlayer(roomId, match, wait + TURN_DURATION);
    const hasWaited = sleep(wait);
    try {
      if (!bot) throw new Error('No bot has the turn');
      const seen = describeScene(match.state);
      const think = (time: number) =>
        this.botBrain.choose(
          limitWalk(match.state, match.turnTime),
          match.terrain,
          bot,
          Date.now() + time,
        );
      // In a short turn after a pass it may start later: a bad shot is worse.
      let plan = await think(Math.max(wait, BOT_DELAY.turn));
      await hasWaited;
      if (isItsTurn() && describeScene(match.state) !== seen) {
        plan = await think(BOT_SECOND_THOUGHT);
      }
      while (plan.length > 0 && isItsTurn()) {
        this.waitForPlayer(roomId, match, TURN_DURATION);
        const count = plan.findIndex(({ type }) => !QUICK_ACTIONS.has(type));
        const step = plan.splice(0, Math.max(1, count < 0 ? plan.length : count));
        const pause = step[0]?.type === 'move' ? BOT_DELAY.walk : BOT_DELAY.item;
        const shown = this.playStep(roomId, match, bot, step);
        // No pause that its time has no room for.
        const left = match.turnEndsAt - Date.now() - shown;
        await sleep(shown + Math.max(0, Math.min(pause, left)));
      }
    } catch (error) {
      this.logger.error(error);
      if (isItsTurn()) this.pass(roomId, match);
    }
  }

  /** Several at once are one update, as the client shows one after the other. Returns how long it takes. */
  private playStep(roomId: string, match: TRunningMatch, bot: TBot, step: TMatchAction[]): number {
    let { state } = match;
    const events: TMatchEvent[] = [];
    step.forEach((action, index) => {
      if (action.type === 'shoot') bot.lastShot = rememberShot(state, action, bot.lastShot);
      const result = applyAction(state, match.terrain, action);
      if (!result.ok) throw new Error(result.reason);
      state = result.state;
      events.push(...result.events.map((e) => ({ ...e, at: e.at + index * BOT_DELAY.between })));
    });
    this.apply(roomId, match, { ok: true, state, events });
    return playbackOf(events, state);
  }

  /** Saves and pays. Returns what it paid each player who stayed, without any bonus. */
  private finish(roomId: string, match: TRunningMatch, winner: string): Map<string, TReward> {
    clearTimeout(match.turnTimer);
    this.matches.delete(roomId);
    const { state, players, bots, startedAt } = match;
    const people = state.characters.filter(({ id, monsterId }) => !bots.has(id) && !monsterId);
    // Whoever left may still lose experience.
    const rewards = new Map(
      people
        .map((character) => {
          const { id } = character;
          const count = (medal: (typeof MEDALS)[number]) =>
            Number(hasMedal(state, character, medal));
          const medals = {
            damage: count('damage'),
            kills: count('kills'),
            assists: count('assists'),
          };
          return [id, { ...getReward(state, id), medals }] as const;
        })
        .filter(([, { exp, gold }]) => exp !== 0 || gold !== 0),
    );
    const { mode, mapId } = state;
    // shortcut: a payment that fails is only logged, try again with the same match id when it happens
    this.matchRepository
      .create({ mode, mapId, winner, players, startedAt, endedAt: new Date() }, rewards)
      .then((progress) => {
        this.payments.next(progress);
        this.finished.next(state);
      })
      .catch((error: unknown) => {
        this.logger.error('A match was not saved, nor paid', error, [...rewards]);
      });
    const stayed = people.filter(({ ghost }) => ghost !== null);
    return new Map(stayed.map((character) => [character.id, getBasePay(state, character)]));
  }
}

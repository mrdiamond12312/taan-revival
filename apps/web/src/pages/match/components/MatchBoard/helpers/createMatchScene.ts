import {
  countKills,
  findLevel,
  MAX_CHARGE,
  MISSIONS,
  SPECIAL_ITEM,
  type TItemBox,
  type TMapScene,
  type TCharacter,
  type TMatchEvent,
  type TMatchState,
  type TDyes,
  type TSex,
} from '@taan/game';
import { type Application, Assets, Container, Sprite } from 'pixi.js';

import { FOLLOW_TIMES, followCamera, getScreen, type TPoint } from '@/game/camera';
import { createMapView } from '@/game/createMapView';
import { applyPose, createSprites, type TPose } from '@/game/createSprites';
import type { TAim } from '@/pages/match/components/MatchBoard/helpers/controls';
import { createActor, type TActor } from '@/pages/match/components/MatchBoard/helpers/createActor';
import { createDirector } from '@/pages/match/components/MatchBoard/helpers/createDirector';
import { createGround } from '@/pages/match/components/MatchBoard/helpers/createGround';
import { createSignal } from '@/pages/match/components/MatchBoard/helpers/createSignal';
import type { TSounds } from '@/pages/match/components/MatchBoard/helpers/createSounds';
import {
  createBox,
  createDamage,
  createExplosion,
  createMissile,
  createCaught,
  createPickup,
  createSceneEffect,
  createSpeech,
  createTrail,
  type TEffect,
} from '@/pages/match/components/MatchBoard/helpers/effects';
import {
  loadAim,
  loadCharacters,
  loadBadge,
  loadDamageDigits,
  loadEffects,
  loadFont,
  loadHoles,
  loadItems,
  loadMonsters,
  loadWeapons,
  type TSceneArt,
} from '@/pages/match/components/MatchBoard/helpers/loadArt';
import {
  createPlayback,
  samplePath,
  type TTimedEvent,
} from '@/pages/match/components/MatchBoard/helpers/playback';
import { watchLoading } from '@/pages/match/components/MatchBoard/helpers/watch-loading';
import { getSpeech } from '@/services/art/api-services';
import { getTerrain } from '@/services/maps/api-services';
import type { TMatchUpdate } from '@/services/session/services';

/** Where the camera looks, above the feet. */
const CHEST = 27;
/** How far the feet of who plays are below the middle of the screen. Measured in the original. */
const FEET_BELOW = 132;
/** Milliseconds of the light when the charge is full. */
const BURST_TIME = 1500;
/** Where the dots of the aim start, from the muzzle. */
const AIM_START = 16;
/** Milliseconds between two chances for a scarecrow to say something. */
const CHATTER_TIME = 4000;
const DAMAGE_HEIGHT = 60;
/** How long the original's animations are shown. */
const AURA_TIMES = { item: 2200, special: 700 };
const CATCH_TIME = 1000;
const BANNER_TIMES = { turn: 2000, level: 2000, end: 4000 };
const BANNER_TOP = -120;
const HURRY_SECONDS = 5;
/** Between two steps of one walk, which must not cut its sound. */
const STEP_PAUSE = 100;
/** The same between two degrees, which are 64 apart. */
const AIM_PAUSE = 100;

/** Who plays, and what is needed to draw them. */
export type TRosterPlayer = {
  id: string;
  weaponId: string;
  /** See `getForm`. */
  form: string;
  outfit: number[];
  dyes?: TDyes | undefined;
  sex?: TSex | undefined;
};

type TMatchSceneOptions = {
  app: Application;
  map: TMapScene;
  playerId: string;
  players: TRosterPlayer[];
  /** Every kind that may come during the match. */
  monsterIds: string[];
  missionId: string | undefined;
  sounds: TSounds;
  onProgress: Record<'weapons' | 'rest', (share: number) => void>;
  /** Once an update has been played back and the scene shows its state. */
  onSettle: (update: TMatchUpdate) => void;
  /** The moment someone is hit, before the state that says so. */
  onHealth: (id: string, health: number) => void;
  /**
   * Each frame, with how much playback is left and how the own character lies. Returns the aim to
   * show, if any.
   */
  onFrame: (elapsed: number, playbackLeft: number, slope?: number) => TAim | undefined;
  /**
   * Each frame, with the top left corner of what the screen shows, where missiles fly, and a number
   * that changes with the ground.
   */
  onCamera: (corner: TPoint, missiles: TPoint[], groundVersion: number) => void;
};

/** Milliseconds: a boomerang has turned, and what it says when it then hits. */
const BONUS_TIMES = { turned: 600, hit: 1400 };
/** Above the feet of who is hit, and above the number. */
const BONUS_HEIGHT = 130;

const SHOT_ANIMATIONS = { first: 'shoot', again: 'again', special: 'shoot-special' } as const;

/** Where something on a path is, turned to where it goes. */
const getPose = (path: TPoint[], progress: number): TPose | undefined => {
  // At the very end there is nothing ahead, so it looks from just before.
  const from = samplePath(path, Math.min(0.99, progress));
  const to = samplePath(path, Math.min(1, progress + 0.01));
  const point = samplePath(path, progress);
  if (!from || !to || !point) return undefined;
  const isFlipped = (path.at(-1)?.x ?? 0) < (path[0]?.x ?? 0);
  // What stands still in the air falls next.
  const isStill = to.x === from.x && to.y === from.y;
  const rotation = isStill ? Math.PI / 2 : Math.atan2(to.y - from.y, to.x - from.x);
  return { ...point, rotation, isFlipped };
};

type TSignal = NonNullable<Extract<TMatchEvent, { type: 'missile' }>['signal']>;
/** From flying level to pointing down, while it hangs in the air after its signal is lost. */
const turnDown = (pose: TPose, time: number, { lostAt, fallsAt }: TSignal): TPose => {
  if (time < lostAt || time >= fallsAt) return pose;
  const level = pose.isFlipped ? Math.PI : 0;
  const done = ((time - lostAt) / (fallsAt - lostAt)) ** 2;
  return { ...pose, rotation: level + (Math.PI / 2 - level) * done };
};
/** Milliseconds: the flash and the static of a signal that is lost. */
const SNAP_TIME = 900;
/** The sound of a lost signal starts this much before, as `make-sounds.ts` in the converter has it. */
const SWISH_TIME = 110;
/** A frame this late comes after the computer slept or the tab was frozen: what was missed is caught up with, unheard. */
const CATCH_UP_TIME = 1000;
/** How long a saucer without a signal is still seen, in milliseconds, and how far it gets. */
const ASTRAY = { time: 900, height: 230, swing: 46 };
/** Follows its shot, and once its signal is lost it swings up and away on its own. */
const steer = (root: Container, pose: TPose, topAt: TPose | undefined, lost: number): void => {
  const share = lost / ASTRAY.time;
  root.visible = share < 1;
  if (share < 0 || !topAt) {
    applyPose(root, pose);
    return;
  }
  const swing = Math.sin(share * Math.PI * 3);
  const side = topAt.isFlipped ? -1 : 1;
  applyPose(root, {
    x: topAt.x + side * ASTRAY.swing * swing * share,
    y: topAt.y - ASTRAY.height * share ** 2,
    rotation: (topAt.isFlipped ? Math.PI : 0) + 0.35 * swing,
    isFlipped: topAt.isFlipped,
  });
  root.alpha = 1 - share ** 3;
};
/** From the middle of what flies back to where its aerial is. */
const RING = 22;
/** Only one of its sprites: another brick each time. */
const pickSprite = (art: TSceneArt | undefined, index: number): TSceneArt | undefined =>
  art && { ...art, sprites: art.sprites.slice(index % art.sprites.length).slice(0, 1) };

/** Everything that moves in a match. It draws what the server decided and decides nothing. */
export const createMatchScene = async ({
  app,
  map,
  playerId,
  players,
  monsterIds,
  missionId,
  sounds,
  onProgress,
  onSettle,
  onHealth,
  onFrame,
  onCamera,
}: TMatchSceneOptions) => {
  const parts = [
    createMapView(map),
    getTerrain(map),
    loadCharacters(players),
    loadMonsters(monsterIds),
    loadItems(map.id),
    loadWeapons(players, onProgress.weapons),
    loadEffects(missionId),
    loadAim(),
    loadDamageDigits(),
    loadHoles(players.map(({ weaponId }) => weaponId)),
    // Without its lines a scarecrow is only quieter.
    missionId ? getSpeech(missionId).catch(() => []) : Promise.resolve([]),
    loadFont(),
  ] as const;
  watchLoading([...parts], onProgress.rest);
  const [
    view,
    terrain,
    characterArt,
    monsterArt,
    itemArt,
    weaponArt,
    effectArt,
    aimArt,
    damageDigits,
    holes,
    speech,
  ] = await Promise.all(parts);
  const ground = view.ground && createGround(app.renderer, view.ground, terrain, holes);

  const actors = new Map<string, TActor>();
  const boxes = new Map<number, TEffect>();
  const missiles = new Map<
    number,
    TEffect & {
      weaponId: string;
      /** The better form has its own art. */
      artId: string;
      isSpecial: boolean;
      /** Or its signal is lost. */
      hasTurned?: boolean;
      /** Its signal is about to go, and can be heard. */
      hasSwished?: boolean;
      bundle: TEffect | undefined;
      /** Told the time of the missile in each frame, so that none is ahead of it. */
      follow: ((time: number) => void)[];
      /** How many have been heard. */
      bounces: number;
      stopSound: () => void;
    }
  >();
  let effects: TEffect[] = [];
  /** The number last shown over each character. */
  const damages = new Map<string, { amount: number; effect: TEffect }>();
  const aimView = new Container();
  const aimArc = new Sprite(aimArt.arc);
  aimArc.anchor.set(0.5);
  const aimPivot = new Container();
  const aimLine = new Sprite(aimArt.line);
  aimLine.anchor.set(0, 0.5);
  aimLine.x = AIM_START;
  aimPivot.addChild(aimLine);
  aimView.addChild(aimArc, aimPivot);
  view.world.addChild(aimView);
  /** Where one's own ghost is going. */
  const targetArt = effectArt.get('ghost-target/scene');
  const target = createSprites(targetArt?.sprites ?? [], (name) => targetArt?.textures.get(name));
  target.root.visible = false;
  view.world.addChild(target.root);
  const showTarget = (point: TPoint | undefined) => {
    target.root.visible = point !== undefined;
    if (point) target.root.position.set(point.x, point.y);
  };

  let state: TMatchState | undefined;
  /** The middle of what it shows. */
  let camera: TPoint | undefined;
  let zoom = 1;
  const director = createDirector();
  /** Who fired last: what flies is theirs. */
  let shooter: TRosterPlayer | undefined;
  const fallStarts = new Map<string, TPoint>();

  const addEffect = (effect: TEffect, parent = view.world) => {
    parent.addChild(effect.root);
    effects.push(effect);
  };
  /** Plays one of the original's animations, unless it is missing. */
  const show = (name: string, duration: number, { x, y }: TPoint, parent?: Container) => {
    const art = effectArt.get(name);
    if (!art) return;
    const effect = createSceneEffect(art, duration);
    effect.root.position.set(x, y);
    addEffect(effect, parent);
  };
  const showBanner = (name: string, duration: number) => {
    show(name, duration, { x: 0, y: BANNER_TOP }, view.overlay);
  };
  /** Someone laughs over what comes next: an item they used, or their charge. */
  const celebrate = (id: string, itemId: string) => {
    const actor = actors.get(id);
    if (!actor) return;
    actor.animate('laugh');
    sounds.play('item-use');
    const kind = itemId === SPECIAL_ITEM ? 'special' : 'item';
    const art = effectArt.get(`${kind}/scene`);
    if (!art) return;
    const duration = AURA_TIMES[kind];
    const icon = itemArt.icons.get(itemId);
    const aura = createSceneEffect(art, duration, new Map([['item_icon', icon]]));
    // The one for the charge is around its own middle.
    if (kind === 'special') aura.root.y = -CHEST;
    const holder = new Container();
    holder.position.copyFrom(actor.root.position);
    holder.addChild(aura.root);
    addEffect({ root: holder, update: aura.update });
  };
  let chatter = 0;
  let turnEndsAt: number | undefined;
  let secondsLeft = 0;
  let walkEndsAt = 0;
  /** Lets one of the speakers say each line meant for this moment, as often as the line should come. */
  const speak = (when: string, speakerIds?: string[]) => {
    const { mission } = state ?? {};
    if (!state || !mission) return;
    const living = state.characters.filter(({ health, monsterId }) => monsterId && health > 0);
    const ids = speakerIds ?? living.map(({ id }) => id);
    for (const { when: moment, rate, text } of speech[mission.level - 1] ?? []) {
      const actor = actors.get(ids[Math.floor(Math.random() * ids.length)] ?? '');
      if (moment !== when || !actor || Math.random() * 100 >= rate) continue;
      // After a kill the lines count the scarecrows still to catch, and else the turns left.
      const left =
        when === 'kill' ? (findLevel(mission)?.goal ?? 0) - countKills(state) : mission.turnsLeft;
      const words = text.replace('$', String(left));
      addEffect(createSpeech(actor.root.x, actor.root.y + actor.top + 8, words));
    }
  };

  /** Hits that follow each other closely show as one number, as in the original. */
  const showDamage = (id: string, { x, y }: TPoint, hit: number) => {
    const last = damages.get(id);
    const isShown = last !== undefined && effects.includes(last.effect);
    if (isShown) {
      effects = effects.filter((effect) => effect !== last.effect);
      last.effect.root.destroy({ children: true });
    }
    const amount = hit + (isShown ? last.amount : 0);
    const effect = createDamage(x, y - DAMAGE_HEIGHT, amount, damageDigits);
    damages.set(id, { amount, effect });
    addEffect(effect);
  };

  const removeMissile = (index: number) => {
    missiles.get(index)?.stopSound();
    missiles.get(index)?.root.destroy();
    missiles.get(index)?.bundle?.root.destroy();
    missiles.delete(index);
  };

  const removeBox = (id: number) => {
    boxes.get(id)?.root.destroy({ children: true });
    boxes.delete(id);
  };
  const syncBoxes = (next: TItemBox[]) => {
    const ids = new Set(next.map(({ id }) => id));
    for (const id of [...boxes.keys()]) if (!ids.has(id)) removeBox(id);
    for (const { id, x, y } of next) {
      if (boxes.has(id)) continue;
      const box = createBox(itemArt.box);
      box.root.position.set(x, y);
      boxes.set(id, box);
      view.world.addChildAt(box.root, 0);
    }
  };

  const lean = (actor: TActor | undefined) => {
    if (actor && ground) actor.setSlope(ground.getSlope(actor.root.position));
  };

  const isGhost = (id: string) => Boolean(state?.characters.find((c) => c.id === id)?.ghost);

  const handleEvent = (event: TMatchEvent) => {
    switch (event.type) {
      case 'walk':
        director.lookBack();
        actors.get(event.id)?.animate('walk');
        walkEndsAt = performance.now() + event.duration + STEP_PAUSE;
        break;
      case 'use':
        celebrate(event.id, event.itemId);
        break;
      case 'shoot': {
        director.lookBack();
        shooter = players.find(({ id }) => id === event.id);
        const actor = actors.get(event.id);
        actor?.setFacing(event.facing);
        actor?.animate(SHOT_ANIMATIONS[event.kind]);
        // It begins with raising the weapon and has the bang where the missile leaves.
        sounds.play(`${event.weaponId}-${event.isSpecial ? 'special-' : ''}fire`);
        break;
      }
      case 'special': {
        director.lookBack();
        const actor = actors.get(event.id);
        actor?.setFacing(event.facing);
        actor?.animate('special');
        sounds.play('special');
        const { backdrop } = weaponArt.get(event.weaponId) ?? {};
        if (backdrop) {
          const effect = createSceneEffect(backdrop, event.duration);
          // Drawn for someone who looks left.
          effect.root.scale.x = -event.facing;
          addEffect(effect, view.backdrop);
        }
        break;
      }
      case 'haunt':
        sounds.play('ghost-move');
        break;
      case 'missile': {
        director.lookBack();
        const { weaponId, isSpecial, path, duration, signal } = event;
        const form = shooter && weaponId.replace(shooter.weaponId, shooter.form);
        const artId = form ?? weaponId;
        const art = weaponArt.get(artId);
        // The dragon has only one kind of shot.
        const shot = isSpecial && art?.special.missile ? art.special : art;
        const stopSound =
          signal && !signal.isFirst
            ? () => undefined
            : sounds.play(`${weaponId}-${isSpecial ? 'special-' : ''}fly`);
        const brick = (state?.turn ?? 0) + event.missile;
        const pick = (all: TSceneArt | undefined) =>
          signal && shot?.bundle ? pickSprite(all, brick) : all;
        const missile = createMissile(pick(shot?.missile));
        // Until the signal is lost, all of a bundle are one picture.
        const bundle = signal && shot?.bundle && createMissile(shot.bundle);
        if (bundle) {
          missile.root.visible = false;
          bundle.root.visible = signal.isFirst;
          view.world.addChild(bundle.root);
        }
        const follow: ((time: number) => void)[] = [];
        missiles.set(event.missile, {
          ...missile,
          weaponId,
          artId,
          isSpecial,
          stopSound,
          bundle,
          follow,
          bounces: 0,
        });
        if (signal?.isFirst && path[0]) {
          const tiedAt = (time: number) => {
            const pose = getPose(path, time / duration);
            if (!pose) return undefined;
            const { x, y, rotation } = pose;
            return { x: x - Math.cos(rotation) * RING, y: y - Math.sin(rotation) * RING };
          };
          addEffect(createSignal(path[0], tiedAt, { lostAt: signal.lostAt, duration }));
        }
        const poseAt = (time: number) => {
          if (bundle && time < signal.lostAt) return undefined;
          const pose = getPose(path, time / duration);
          return pose && signal ? turnDown(pose, time, signal) : pose;
        };
        const addTrails = (isInFront: boolean) => {
          for (const trail of [pick(shot?.trail), itemArt.trails.get(event.boostId ?? '')]) {
            const sprites = trail?.sprites.filter((each) => Boolean(each.isInFront) === isInFront);
            if (!trail || !sprites?.length) continue;
            const effect = createTrail({ ...trail, sprites }, duration, poseAt);
            follow.push(effect.follow);
            addEffect(effect);
          }
        };
        addTrails(false);
        view.world.addChild(missile.root);
        addTrails(true);
        break;
      }
      case 'explode': {
        const { weaponId = '', artId = '', isSpecial } = missiles.get(event.missile) ?? {};
        const art = weaponArt.get(artId);
        removeMissile(event.missile);
        sounds.play(`${weaponId}-${isSpecial ? 'special-' : ''}explosion`);
        ground?.dig(event.crater);
        for (const { id, health } of state?.characters ?? []) if (health > 0) lean(actors.get(id));
        addEffect(
          createExplosion(
            event.crater,
            (isSpecial ? art?.special.explosion : undefined) ?? art?.explosion,
          ),
        );
        director.hit(event.missile, event.crater, weaponId, Boolean(isSpecial));
        break;
      }
      case 'catch': {
        const box = boxes.get(event.boxId);
        sounds.play(isGhost(event.id) ? 'ghost-get' : 'item-get');
        const icon = itemArt.icons.get(event.itemId ?? '');
        if (icon && event.id === playerId) addEffect(createCaught(icon), view.overlay);
        if (box) {
          const { x, y } = box.root;
          const { caught } = itemArt.box;
          if (caught) {
            const effect = createSceneEffect(caught, CATCH_TIME);
            effect.root.position.set(x, y);
            addEffect(effect);
          }
          if (icon && event.id !== playerId) addEffect(createPickup(x, y, icon));
        }
        removeBox(event.boxId);
        break;
      }
      case 'damage': {
        const actor = actors.get(event.id);
        if (!actor) break;
        actor.setHealth(event.health);
        onHealth(event.id, event.health);
        actor.animate('hurt');
        if (event.health > 0) speak('hit', [event.id]);
        showDamage(event.id, actor.root, event.amount);
        if (event.isBonus) {
          const { x, y } = actor.root;
          show('boomerang/hit', BONUS_TIMES.hit, { x, y: y - BONUS_HEIGHT });
        }
        break;
      }
      case 'fall': {
        const actor = actors.get(event.id);
        if (actor) fallStarts.set(event.id, { x: actor.root.x, y: actor.root.y });
        break;
      }
      case 'death': {
        const actor = actors.get(event.id);
        actor?.die();
        const isPlayer = players.some(({ id }) => id === event.id);
        if (actor && isPlayer) {
          director.lookBack();
          director.kill(() => ({ x: actor.root.x, y: actor.root.y - CHEST }));
        }
        speak('death', [event.id]);
        sounds.play('death');
        break;
      }
      case 'level':
        showBanner('mission/clear', BANNER_TIMES.level);
        break;
      // The camera does all of it.
      case 'intro':
        break;
      // Shown and heard with the state that follows, once the explosion has been seen.
      case 'turn':
      case 'end':
        break;
    }
  };

  const handleProgress = (event: TTimedEvent, progress: number) => {
    if (event.type === 'intro') {
      const index = Math.min(event.ids.length - 1, Math.floor(progress * event.ids.length));
      const body = actors.get(event.ids[index] ?? '')?.root;
      if (body) director.show({ x: body.x, y: body.y - CHEST });
      return;
    }
    if (event.type === 'special') director.windUp(progress < 1);
    if (event.type === 'special' || event.type === 'shoot') return;
    if (event.type === 'fall') {
      const start = fallStarts.get(event.id);
      if (!start) return;
      const x = start.x + (event.x - start.x) * progress;
      const y = start.y + (event.y - start.y) * progress ** 2;
      const actor = actors.get(event.id);
      actor?.root.position.set(x, y);
      if (progress === 1) lean(actor);
      return;
    }

    const point = samplePath(event.path, progress);
    if (!point) return;
    if (event.type === 'walk') {
      const actor = actors.get(event.id);
      const [first] = event.path;
      const last = event.path.at(-1);
      if (first && last) actor?.setFacing(last.x - first.x);
      actor?.root.position.copyFrom(point);
      lean(actor);
      return;
    }
    if (event.type === 'haunt') {
      const [from, to] = event.path;
      if (!from || !to) return;
      const [x, y] = [to.x - from.x, to.y - from.y];
      const length = Math.max(1, Math.hypot(x, y));
      const course = progress < 1 ? { x: x / length, y: y / length } : undefined;
      actors.get(event.id)?.setGhost(point, course);
      return;
    }

    const missile = missiles.get(event.missile);
    if (!missile) return;
    const pose = getPose(event.path, progress);
    const { bonusAt, duration, path, signal } = event;
    const time = progress * duration;
    if (pose) applyPose(missile.root, signal ? turnDown(pose, time, signal) : pose);
    if (pose && missile.bundle && signal?.isFirst) {
      const top = getPose(path, signal.lostAt / duration);
      steer(missile.bundle.root, pose, top, time - signal.lostAt);
    }
    if (signal?.isFirst && !missile.hasSwished && time >= signal.lostAt - SWISH_TIME) {
      missile.hasSwished = true;
      sounds.play(`${event.weaponId}-${event.isSpecial ? 'special-' : ''}snap`);
    }
    if (signal && !missile.hasTurned && time >= signal.lostAt) {
      missile.hasTurned = true;
      missile.root.visible = true;
      if (signal.isFirst) {
        show('gravitydagger/lost', SNAP_TIME, point);
        missile.stopSound();
      }
    }
    const bounceAt = event.bouncesAt?.[missile.bounces];
    if (bounceAt !== undefined && time >= bounceAt) {
      missile.bounces++;
      sounds.play(`${event.weaponId}-${event.isSpecial ? 'special-' : ''}bounce`);
    }
    if (bonusAt !== undefined && !missile.hasTurned && time >= bonusAt) {
      missile.hasTurned = true;
      sounds.play('charged');
      show('boomerang/turned', BONUS_TIMES.turned, point);
      const sparkles = effectArt.get('boomerang/sparkles');
      if (sparkles) {
        const rest = (time: number) => getPose(path, (time + bonusAt) / duration);
        const effect = createTrail(sparkles, duration - bonusAt, rest);
        missile.follow.push((now) => {
          effect.follow(now - bonusAt);
        });
        addEffect(effect);
      }
    }
    for (const follow of missile.follow) follow(time);
    if (progress < 1) director.fly(event.missile, point);
    else director.drop(event.missile);
  };

  /** The banners and sounds for what is new. */
  const announce = (before: TMatchState | undefined, next: TMatchState) => {
    const { mission, winner } = next;
    const chargeOf = (of?: TMatchState) => of?.characters.find(({ id }) => id === playerId)?.charge;
    if (winner) {
      if (before?.winner) return;
      sounds.play('game-end');
      const team = next.characters.find(({ id }) => id === playerId)?.team;
      const versus = winner === 1 ? 'end/red' : 'end/blue';
      const missionEnd = winner === team ? 'mission/all-clear' : 'mission/failed';
      if (winner !== 'draw') showBanner(mission ? missionEnd : versus, BANNER_TIMES.end);
      return;
    }
    if (before && chargeOf(before) !== MAX_CHARGE && chargeOf(next) === MAX_CHARGE) {
      sounds.play('charged');
      const body = actors.get(playerId)?.root;
      if (body) show('ready/burst', BURST_TIME, body);
    }
    if (!before) sounds.play('game-start');
    else if (next.activeId === playerId && next.turn !== before.turn) sounds.play('turn');
    if (mission && mission.level !== before?.mission?.level) {
      const isLast = mission.level === MISSIONS[mission.missionId]?.levels.length;
      showBanner(`mission/level-${isLast ? 'final' : mission.level}`, BANNER_TIMES.level);
    } else if (next.activeId === playerId && next.turn !== before?.turn) {
      showBanner('turn/yours', BANNER_TIMES.turn);
    }
  };

  const syncActors = ({ characters }: TMatchState, activeId: string | undefined) => {
    const ids = new Set(characters.map(({ id }) => id));
    for (const [id, actor] of actors) {
      if (ids.has(id)) continue;
      actor.root.destroy({ children: true });
      actors.delete(id);
    }
    for (const character of characters) {
      let actor = actors.get(character.id);
      if (!actor) {
        const art = character.monsterId
          ? monsterArt.get(character.monsterId)
          : characterArt.get(character.id);
        actor = createActor(character, art, {
          aura: effectArt.get('ready/aura'),
          marker: effectArt.get(character.team === 1 ? 'turn/marker-red' : 'turn/marker-blue'),
          flag: effectArt.get(character.team === 1 ? 'captain/red' : 'captain/blue'),
          grave: effectArt.get('death/grave'),
          ghost: effectArt.get('death/ghost'),
          ghostBody: effectArt.get('ghost/body'),
          statuses: {
            poison: effectArt.get('status/poison'),
            stun: effectArt.get('status/stun'),
            freeze: effectArt.get('status/freeze'),
            root: effectArt.get('status/root'),
            rage: effectArt.get('status/rage'),
          },
        });
        actors.set(character.id, actor);
        const { root, setBadge } = actor;
        if (character.level) {
          void loadBadge(character.level).then((badge) => {
            if (!root.destroyed) setBadge(badge);
          });
        }
        view.world.addChildAt(actor.root, 0);
      }
      actor.set(character, character.id === activeId);
    }
  };

  const settle = (update: TMatchUpdate) => {
    const wasGhost = isGhost(playerId);
    // A missile that left the map never explodes.
    for (const index of [...missiles.keys()]) removeMissile(index);
    const before = state;
    if (before?.activeId !== update.state.activeId) director.lookBack();
    state = update.state;
    director.reset();
    fallStarts.clear();
    ground?.setCraters(state.craters);
    syncBoxes(state.boxes);

    syncActors(state, state.winner ? undefined : state.activeId);
    const me = state.characters.find(({ id }) => id === playerId);
    showTarget(state.winner ? undefined : me?.ghost?.target);
    if (before && !wasGhost && isGhost(playerId)) sounds.play('ghost-appear');
    if (before && state.boxes.some(({ id }) => before.boxes.every((box) => box.id !== id))) {
      sounds.play('item-appear');
    }
    announce(before, state);
    if (before?.mission?.level !== state.mission?.level) speak('start');
    else if (before && countKills(before) !== countKills(state)) speak('kill');
    else if (before && before.turn !== state.turn) speak('turn');
    onSettle(update);
  };

  const playback = createPlayback({
    onEvent: handleEvent,
    onProgress: handleProgress,
    onSettle: settle,
  });

  let lastElevation: number | undefined;
  let aimEndsAt = 0;
  let wasCharging = false;
  const showAim = (aim: TAim | undefined) => {
    const actor = actors.get(playerId);
    // During playback the newest turn may be ours while the screen still shows someone else's.
    const isShown = Boolean(aim && actor) && state?.activeId === playerId && !state.winner;
    aimView.visible = isShown;
    const power = isShown ? (aim?.power ?? 0) : 0;
    sounds.loop('gauge', power > 0);
    if (wasCharging && power === 0) sounds.play('gauge-stop');
    wasCharging = power > 0;
    // From the body and not the horizon, and the same to both sides: walking and turning are silent.
    const elevation = isShown && aim ? Math.abs(aim.angle - aim.slope - 90) : undefined;
    const isRaised = elevation !== undefined && lastElevation !== undefined;
    if (isRaised && elevation !== lastElevation) aimEndsAt = performance.now() + AIM_PAUSE;
    sounds.loop('aim', isShown && performance.now() < aimEndsAt);
    lastElevation = elevation;
    actor?.setCharging(power > 0);
    if (!isShown || !aim || !actor) return;
    actor.setFacing(aim.facing);
    aimView.position.copyFrom(actor.getMuzzle());
    aimArc.scale.x = aim.facing;
    aimArc.angle = -actor.getSlope();
    aimPivot.angle = -aim.angle;
  };

  /** Ticks through the last seconds of one's own turn. */
  const hurry = () => {
    if (turnEndsAt === undefined) return;
    const seconds = Math.ceil((turnEndsAt - Date.now()) / 1000);
    if (seconds === secondsLeft) return;
    secondsLeft = seconds;
    const isMine = state?.activeId === playerId && !state.winner;
    if (isMine && seconds > 0 && seconds <= HURRY_SECONDS) sounds.play('hurry');
  };

  /** For whoever asked their system for less movement. */
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const moveCamera = (elapsed: number) => {
    const active = state && actors.get(state.activeId)?.root;
    const focus = director.getFocus();
    const target = focus ?? (active && { x: active.x, y: active.y - FEET_BELOW });
    if (target && !director.isAway()) {
      const followTime = focus ? FOLLOW_TIMES.missile : FOLLOW_TIMES.player;
      camera = camera ? followCamera(camera, target, elapsed, followTime) : target;
    }
    zoom = followCamera({ x: zoom, y: 0 }, { x: director.getZoom(), y: 0 }, elapsed).x;
    const { width, height } = getScreen(app.screen, zoom);
    const { x, y } = camera ?? { x: width / 2, y: height / 2 };
    const placed = view.moveCamera({ x: x - width / 2, y: y - height / 2 }, app.screen, zoom);
    // Not before the first player is there, so that the match does not open with a long scroll.
    if (camera) camera = { x: placed.x + width / 2, y: placed.y + height / 2 };
    const shake = director.getShake();
    if (!isCalm.matches && (shake.x !== 0 || shake.y !== 0)) {
      view.moveCamera({ x: placed.x + shake.x, y: placed.y + shake.y }, app.screen, zoom);
    }
    const flying = [...missiles.values()].filter(({ root }) => root.visible);
    onCamera(
      placed,
      flying.map(({ root }) => ({ x: root.x, y: root.y })),
      ground?.getVersion() ?? 0,
    );
  };

  app.ticker.add(({ elapsedMS: realTime }) => {
    sounds.setCatchingUp(realTime > CATCH_UP_TIME);
    const elapsedMS = director.slowDown(realTime);
    playback.advance(elapsedMS);
    director.follow(elapsedMS);
    // Rounded as the game's slopes are: Pixi keeps it in radians.
    const slope = Math.round(actors.get(playerId)?.getSlope() ?? 0);
    showAim(onFrame(realTime, Math.max(0, playback.getRemaining()), slope));
    hurry();
    sounds.loop('move', performance.now() < walkEndsAt);
    view.update(elapsedMS);
    if (target.root.visible) target.setTime(performance.now());
    for (const box of boxes.values()) box.update(elapsedMS);
    for (const actor of actors.values()) actor.update(elapsedMS);
    for (const missile of missiles.values()) missile.update(elapsedMS);
    effects = effects.filter((effect) => {
      const isRunning = effect.update(elapsedMS);
      if (!isRunning) effect.root.destroy({ children: true });
      return isRunning;
    });
    chatter += elapsedMS;
    if (chatter > CHATTER_TIME) {
      chatter = 0;
      speak('normal');
    }
    moveCamera(realTime);
  });

  return {
    root: view.root,
    getTerrain: () => ground?.getTerrain(),
    drawMinimap: (canvas: HTMLCanvasElement) => ground?.drawSmall(canvas),
    /** Turns the own character around on this screen only. */
    setFacing: (facing: TCharacter['facing']) => {
      actors.get(playerId)?.setFacing(facing);
    },
    /** Plays the events back, after whatever is still playing, then shows the state. */
    play: (update: TMatchUpdate) => {
      // Nothing has been settled yet, but the intro has to show them.
      if (update.events.some(({ type }) => type === 'intro')) syncActors(update.state, undefined);
      playback.add(update);
    },
    /** The browser asks for no frames while the tab is hidden, but the match has to be heard. */
    runHidden: () => {
      if (document.hidden) app.ticker.update();
    },
    /** Undefined while the time stands still. */
    setTurnEnd: (next: number | undefined) => {
      turnEndsAt = next;
    },
    /** By screen pixels. The camera stays there for a moment, or until something happens. */
    lookAround: (x: number, y: number) => {
      if (!camera) return;
      director.lookAway();
      const scale = view.root.scale.x;
      camera = { x: camera.x + x / scale, y: camera.y + y / scale };
    },
    /** The same, but straight to a place on the map. */
    lookAt: (x: number, y: number) => {
      director.lookAway();
      camera = { x, y };
    },
    setCameraFree: director.setFree,
    /** Marks where one's own ghost is sent, by screen pixels, and returns the place on the map. */
    aimGhost: (x: number, y: number) => {
      const place = view.world.toLocal({ x, y });
      showTarget(place);
      sounds.play('ghost-target');
      return { x: place.x, y: place.y };
    },
    destroy: () => {
      ground?.destroy();
      void Assets.unload(view.urls);
    },
  };
};

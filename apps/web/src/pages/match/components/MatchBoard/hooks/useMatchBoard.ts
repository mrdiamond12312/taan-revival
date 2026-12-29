import { canGiveItems, MAX_CHARGE, MISSIONS, type TMapScene } from '@taan/game';
import type { Application } from 'pixi.js';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import { usePixiStage } from '@/game/usePixiStage';
import { getMusicVolume, getSettings, getSoundVolume } from '@/helpers/settings';
import { useSettings } from '@/hooks/useSettings';
import {
  createControls,
  type TControl,
} from '@/pages/match/components/MatchBoard/helpers/controls';
import {
  createMatchScene,
  type TRosterPlayer,
} from '@/pages/match/components/MatchBoard/helpers/createMatchScene';
import { createPrediction } from '@/pages/match/components/MatchBoard/helpers/createPrediction';
import { createSounds } from '@/pages/match/components/MatchBoard/helpers/createSounds';
import { drawDots } from '@/pages/match/components/MatchBoard/helpers/draw-dots';
import { joinProgress } from '@/pages/match/components/MatchBoard/helpers/watch-loading';
import { sendCharge, sendLoaded, sendProgress } from '@/services/match/api-services';
import { useMatchAction } from '@/services/match/services';
import { useLeaveRoom } from '@/services/rooms/services';
import { type TMatchUpdate, useUpdateSession, useSession } from '@/services/session/services';

export type TMatchBoardProps = {
  map: TMapScene;
  playerId: string;
  /** Everyone, as JSON of `TRosterPlayer[]` so that it stays the same from turn to turn. */
  players: string;
  update: TMatchUpdate;
};

const SCREEN_WIDTH = 1024;
/** Pixels of the original's screen next to its edges where the mouse moves the view. Measured. */
const EDGE = 64;
/** Pixels a millisecond for each step of the setting: at the middle one, 650 a second as in the original. */
const EDGE_SPEED = 0.13;
const RESULT_DELAY = 3500;
/** The others are told how much is loaded in steps of this many percent. */
const PROGRESS_STEP = 10;
/** A press that moves less than this is a click, and no look around. */
const CLICK_SLOP = 6;
const CONTROL_KEYS: Partial<Record<string, TControl>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
  Space: 'fire',
};
const ITEM_KEYS = ['F1', 'F2', 'F3', 'F4'];
const SPECIAL_KEY = 'KeyX';

/** Keys belong to a field or a dialog while the focus is in one. */
const isGameKey = (event: KeyboardEvent) =>
  !event.ctrlKey &&
  !event.altKey &&
  !event.metaKey &&
  !(event.target instanceof Element && event.target.closest('input, dialog, .ant-popover'));

export const useMatchBoard = ({ map, playerId, players, update }: TMatchBoardProps) => {
  const { mutate: act } = useMatchAction();
  const leaveRoom = useLeaveRoom();
  const updateSession = useUpdateSession();
  /** What the screen shows, which is behind `update` while events play back. */
  const [shown, setShown] = useState<TMatchUpdate>();
  const missionId = update.state.mission?.missionId;
  /** How much of what the match needs is there, of 1. */
  const [loadedShare, setLoadedShare] = useState(0);
  const viewRef = useRef<HTMLDivElement>(null);
  const groundRef = useRef<HTMLCanvasElement>(null);
  const missilesRef = useRef<SVGPathElement>(null);
  const pressedRef = useRef({ x: 0, y: 0 });
  /** The finger or mouse that looks around, and where it was last: others may hold buttons. */
  const dragRef = useRef<{ id: number; x: number; y: number }>(undefined);
  /** At which edges the mouse is: -1, 0 or 1 each way. `scale` is how large the screen is drawn. */
  const edgeRef = useRef({ x: 0, y: 0, scale: 1 });
  const settings = useSettings();
  const [areOptionsOpen, setAreOptionsOpen] = useState(false);
  const [isLeaveAsked, setIsLeaveAsked] = useState(false);
  const [isCameraFree, setIsCameraFree] = useState(false);

  const create = useCallback(
    async (app: Application) => {
      const controls = createControls({
        playerId,
        act: (action) => {
          const predicted = action.type === 'move' ? prediction.predict(action) : undefined;
          if (!predicted || predicted.isChange) {
            act(action, {
              onError: () => {
                const actual = prediction.reject();
                if (actual) play(actual);
                controls.fail();
              },
            });
          }
          if (predicted) play(predicted.update);
        },
        onCharge: sendCharge,
      });
      const roster = JSON.parse(players) as TRosterPlayer[];
      const onProgress = joinProgress(['sounds', 'weapons', 'rest'], setLoadedShare);
      const sounds = await createSounds(
        map.id,
        roster.map(({ weaponId }) => weaponId),
        onProgress.sounds,
      );
      const scene = await createMatchScene({
        app,
        map,
        playerId,
        players: roster,
        missionId,
        monsterIds: MISSIONS[missionId ?? '']?.levels.map(({ monsterId }) => monsterId) ?? [],
        sounds,
        onProgress,
        onSettle: (settled) => {
          controls.settle(settled.state);
          setShown(settled);
        },
        onHealth: (id, health) => {
          setShown((before) => {
            if (!before) return before;
            const characters = before.state.characters.map((character) =>
              character.id === id ? { ...character, health } : character,
            );
            return { ...before, state: { ...before.state, characters } };
          });
        },
        onFrame: (elapsed, playbackLeft, slope) => {
          controls.update(elapsed, playbackLeft, slope);
          const facing = controls.getFacing();
          if (facing) scene.setFacing(facing);
          const { x, y, scale } = edgeRef.current;
          const distance = elapsed * EDGE_SPEED * getSettings().scrollSpeed * scale;
          if (distance > 0 && (x !== 0 || y !== 0)) scene.lookAround(x * distance, y * distance);
          return controls.getAim();
        },
        // Straight to the page: it moves every frame.
        onCamera: ({ x, y }, missiles, groundVersion) => {
          const viewStyle = viewRef.current?.style;
          viewStyle?.setProperty('--x', String(x));
          viewStyle?.setProperty('--y', String(y));
          // Less than the original's on a phone.
          viewStyle?.setProperty('--height', String(app.screen.height));
          missilesRef.current?.setAttribute('d', drawDots(missiles));
          const canvas = groundRef.current;
          // Another size empties it.
          const drawn = `${groundVersion} ${canvas?.width}`;
          if (canvas && canvas.dataset.drawn !== drawn) {
            scene.drawMinimap(canvas);
            canvas.dataset.drawn = drawn;
          }
        },
      });
      const prediction = createPrediction(playerId, scene.getTerrain);
      const play = (next: TMatchUpdate) => {
        controls.sync(next.state, next.events);
        scene.play(next);
      };
      await sounds.loaded;
      return {
        ...scene,
        controls,
        setVolumes: sounds.setVolumes,
        finish: sounds.finish,
        play: (next: TMatchUpdate) => {
          const news = prediction.receive(next);
          if (news) play(news);
        },
        destroy: () => {
          sounds.destroy();
          scene.destroy();
        },
      };
    },
    [act, players, map, missionId, playerId],
  );
  const { containerRef, stage, error } = usePixiStage(create);

  useEffect(() => {
    if (!stage) return undefined;
    const clock = new Worker(new URL('../helpers/background-clock.ts', import.meta.url), {
      type: 'module',
    });
    clock.addEventListener('message', stage.runHidden);
    return () => {
      clock.removeEventListener('message', stage.runHidden);
      clock.terminate();
    };
  }, [stage]);

  const { isLoading } = update;
  const percent = Math.floor((loadedShare * 100) / PROGRESS_STEP) * PROGRESS_STEP;
  useEffect(() => {
    if (isLoading && percent > 0) sendProgress(percent);
  }, [isLoading, percent]);

  // Two updates that arrive within one render lose the first one's events, never its state.
  const playedRef = useRef<{ stage: typeof stage; update: TMatchUpdate }>(undefined);
  useEffect(() => {
    if (stage && update.isLoading) {
      sendLoaded();
      // So that the first events, the intro, are played on this stage.
      playedRef.current = { stage, update };
      return;
    }
    const played = playedRef.current;
    if (!stage || (played?.stage === stage && played.update === update)) return;
    playedRef.current = { stage, update };
    // A new stage has nothing to start the events from.
    stage.play(played?.stage === stage ? update : { ...update, events: [] });
  }, [stage, update]);

  const turn = shown?.state.turn;
  const { clock: newest, loading } = useSession().data ?? {};
  // It stays as it was until the shot has been played back.
  const clock =
    newest?.turn === turn ? newest : shown && { endsAt: shown.turnEndsAt, stoppedAt: undefined };
  const hurryAt = clock && !clock.stoppedAt ? clock.endsAt : undefined;
  useEffect(() => {
    stage?.setTurnEnd(hurryAt);
  }, [stage, hurryAt]);

  const characters = shown?.state.characters ?? [];
  const active = characters.find(({ id }) => id === shown?.state.activeId);
  const me = characters.find(({ id }) => id === playerId);
  const isMyTurn = active?.id === playerId && !shown?.state.winner;
  const canAim = me !== undefined && me.health > 0 && !shown?.state.winner;
  const isGhost = Boolean(me?.ghost) && !shown?.state.winner;
  // Only for ghosts: whoever plays again, or sees the end, is shown what happens.
  useEffect(() => {
    stage?.setCameraFree(isGhost && isCameraFree);
  }, [stage, isGhost, isCameraFree]);
  const canUseItems = isMyTurn || (canGiveItems(me, active) && !shown?.state.winner);
  const applyItem = (slot: number) => {
    if (canUseItems && me?.items[slot]) stage?.controls.useItem(slot);
  };
  const dropItem = (slot: number) => {
    if (me?.items[slot]) stage?.controls.dropItem(slot);
  };
  // The original first shows who won.
  const winner = shown?.state.winner;
  const team = me?.team;
  const [isResultShown, setIsResultShown] = useState(false);
  useEffect(() => {
    if (!winner) return undefined;
    const timer = setTimeout(() => {
      setIsResultShown(true);
      stage?.finish(winner === team);
    }, RESULT_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [winner, team, stage]);
  const canUseSpecial = isMyTurn && me?.charge === MAX_CHARGE;
  const applySpecial = () => {
    if (canUseSpecial) stage?.controls.useSpecial();
  };
  const onSpecialKey = useEffectEvent(applySpecial);
  const onItemKey = useEffectEvent(applyItem);

  useEffect(() => {
    stage?.setVolumes({ music: getMusicVolume(settings), sound: getSoundVolume(settings) });
  }, [stage, settings]);

  useEffect(() => {
    if (!stage) return;
    const { controls } = stage;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isGameKey(event)) return;
      const control = CONTROL_KEYS[event.code];
      if (control) {
        event.preventDefault();
        // A refused action lets go of the key; repeating must not press it again.
        if (!event.repeat) controls.press(control);
      } else if (ITEM_KEYS.includes(event.code)) {
        // F1 and F3 are the browser's help and search.
        event.preventDefault();
        if (!event.repeat) onItemKey(ITEM_KEYS.indexOf(event.code));
      } else if (event.code === 'F9') {
        controls.pass();
      } else if (event.code === SPECIAL_KEY && !event.repeat) {
        onSpecialKey();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const control = CONTROL_KEYS[event.code];
      if (!control) return;
      // Or Space would also click the button that was used last.
      if (isGameKey(event)) event.preventDefault();
      controls.release(control);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', controls.cancel);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', controls.cancel);
    };
  }, [stage]);

  return {
    containerRef,
    error,
    controls: stage?.controls,
    state: shown?.state,
    clock,
    me,
    active,
    isMyTurn,
    canAim,
    isGhost,
    isCameraFree,
    toggleCamera: () => {
      setIsCameraFree((before) => !before);
    },
    canUseItems,
    applyItem,
    dropItem,
    canUseSpecial,
    applySpecial,
    isResultShown,
    minimapRefs: { viewRef, groundRef, missilesRef },
    isLoading: !shown && (!stage || isLoading),
    loadedShare: stage ? 1 : loadedShare,
    loading,
    lookAt: stage?.lookAt,
    areOptionsOpen,
    setAreOptionsOpen,
    isRulerShown: settings.isRulerShown,
    isLeaveAsked,
    setIsLeaveAsked,
    isLeaving: leaveRoom.isPending,
    leave: () => {
      leaveRoom.mutate(undefined);
    },
    backToRoom: () => {
      updateSession({ match: null });
    },
    onHover: (event: React.PointerEvent) => {
      const screen = event.currentTarget;
      const rect = screen.getBoundingClientRect();
      const reach = (EDGE * rect.width) / SCREEN_WIDTH;
      const getEdge = (at: number, start: number, end: number) =>
        Number(at > end - reach) - Number(at < start + reach);
      // Not while something is clicked or dragged, and not for a finger, which has no other place to go.
      const isFree =
        event.pointerType === 'mouse' &&
        event.buttons === 0 &&
        !(event.target instanceof Element && event.target.closest('button, svg, section'));
      edgeRef.current = {
        x: isFree ? getEdge(event.clientX, rect.left, rect.right) : 0,
        y: isFree ? getEdge(event.clientY, rect.top, rect.bottom) : 0,
        scale: screen.clientWidth / SCREEN_WIDTH,
      };
    },
    onHoverEnd: () => {
      edgeRef.current = { x: 0, y: 0, scale: 1 };
    },
    onPointerDown: (event: React.PointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      pressedRef.current = { x: event.clientX, y: event.clientY };
      dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerUp: (event: React.PointerEvent) => {
      const { x, y } = pressedRef.current;
      if (!stage || !isGhost || Math.hypot(event.clientX - x, event.clientY - y) > CLICK_SLOP) {
        return;
      }
      // The screen may be drawn smaller or larger than it is.
      const { currentTarget: screen } = event;
      const rect = screen.getBoundingClientRect();
      const place = stage.aimGhost(
        ((event.clientX - rect.left) * screen.clientWidth) / rect.width,
        ((event.clientY - rect.top) * screen.clientHeight) / rect.height,
      );
      stage.controls.haunt(place);
    },
    onPointerMove: (event: React.PointerEvent) => {
      const last = dragRef.current;
      if (event.buttons !== 1 || last?.id !== event.pointerId) return;
      // Not `movementX`, which browsers on phones leave out or count in other pixels.
      const { clientX: x, clientY: y, currentTarget: screen } = event;
      const scale = screen.clientWidth / screen.getBoundingClientRect().width;
      stage?.lookAround((last.x - x) * scale, (last.y - y) * scale);
      dragRef.current = { ...last, x, y };
    },
  };
};

import {
  getMuzzle,
  getTurnStamina,
  isEnraged,
  MAX_CHARGE,
  MONSTERS,
  type TCharacter,
} from '@taan/game';
import { Container, FillGradient, Graphics, Sprite, Text } from 'pixi.js';

import { TEAMS } from '@/constants/team';
import type { TPoint } from '@/game/camera';
import { createSprites } from '@/game/createSprites';
import {
  createDressedBody,
  createGhostBody,
} from '@/pages/match/components/MatchBoard/helpers/createDressedBody';
import type { TCharacterArt, TSceneArt } from '@/pages/match/components/MatchBoard/helpers/loadArt';
import type { TAnimationName } from '@/services/art/api-services';

/** The original draws characters this much smaller in a match than in rooms. */
const BODY_SCALE = 0.65;
/** Ahead of the origin of its art, before scaling: names, bars and leaning go by it. From videos. */
const BODY_MIDDLE = 7.5;
/** From the feet to where the glow of a charge starts: it moves along when the body leans. */
const AURA_HEIGHT = 11;
const BODY = { width: 40, height: 45 };
const BAR = { width: 42, height: 7 };
/** Below the feet, as in the original. */
const LABELS = { name: 12, bar: 31, stamina: 40 };
/** Behind the name, so that it can be read on any ground. */
const PLATE = { side: 6, height: 17, radius: 5 };
/** Where the corner of the level's badge is, left of that. */
const BADGE = { left: -34, top: 1 };
/** Above the feet. */
const MARKER_HEIGHT = 79;
const STAMINA_HEIGHT = 3;
const LABEL_GAP = 12;
/** How long those that end last, before the character lies still again. */
const ONCE: Partial<Record<TAnimationName, number>> = {
  hurt: 500,
  laugh: 1500,
  shoot: 1400,
  again: 1400,
  'shoot-special': 1400,
  // Until the shot.
  special: Infinity,
  dead: Infinity,
};
/** From dying until nothing is left of a scarecrow. */
const REMAINS_TIME = 2000;
/** From dying until the grave stands there. */
const GRAVE_DELAY = 1000;
/** From dying until the ghost has taken shape and can fly about. */
const GHOST_DELAY = 2200;
/** How a ghost floats: pixels up and down, and milliseconds. */
const GHOST_FLOAT = { height: 4, period: 2400 };
/** The white light behind it, and where its name is, in pixels from its middle. */
const GHOST_GLOW = { size: 96, below: 14 };
const GHOST_NAME = 27;
/** What a flying ghost leaves behind: pixels, and how faint, as in the original's two scenes. */
const GHOST_TRAIL = [
  { behind: 16, alpha: 0.3 },
  { behind: 32, alpha: 0.15 },
];

const createBody = (art: TCharacterArt | undefined, color: string) => {
  if (art && 'own' in art) {
    const dressed = createDressedBody(art);
    dressed.root.scale.set(BODY_SCALE);
    dressed.root.pivot.x = BODY_MIDDLE;
    return { ...dressed, canLie: true };
  }
  if (art) {
    const { animations, originX, originY } = art.meta;
    const root = new Sprite(art.textures[0]);
    root.pivot.set(originX, originY);
    root.scale.set(BODY_SCALE);
    const show = (animation: TAnimationName, time: number, isLooping: boolean) => {
      const { frames, frameDuration } = animations[animation] ?? animations.idle;
      const step = Math.floor(time / frameDuration);
      const index = isLooping ? step % frames.length : Math.min(step, frames.length - 1);
      root.texture = art.textures[frames[index] ?? 0] ?? root.texture;
    };
    return { root, show, canLie: Boolean(animations.dead) };
  }
  const root = new Graphics()
    .roundRect(-BODY.width / 2, -BODY.height, BODY.width, BODY.height, 16)
    .fill(color)
    .stroke({ width: 3, color: 0x000000 })
    .circle(9, -BODY.height + 18, 6)
    .fill(0xffffff)
    .circle(11, -BODY.height + 18, 3)
    .fill(0x000000);
  return { root, show: () => undefined, canLie: false };
};

export type TActorEffects = {
  /** Above whoever's turn it is. */
  marker: TSceneArt | undefined;
  /** Behind whoever has a full charge. */
  aura: TSceneArt | undefined;
  /** Behind the captain of a team. */
  flag: TSceneArt | undefined;
  grave: TSceneArt | undefined;
  /** The cloud that rises from the grave, and the body of the ghost it becomes. */
  ghost: TSceneArt | undefined;
  ghostBody: TSceneArt | undefined;
  /** On whoever has one. The fish gives its owner nothing to see. */
  statuses: Record<'poison' | 'stun' | 'freeze' | 'root' | 'rage', TSceneArt | undefined>;
};

const createScene = (art: TSceneArt | undefined) =>
  createSprites(art?.sprites ?? [], (name) => art?.textures.get(name));

/** The original's files have no picture of it: this is drawn to look like it does in videos. */
const createGlow = () => {
  const gradient = new FillGradient({
    type: 'radial',
    colorStops: [
      { offset: 0, color: '#ffffffff' },
      { offset: 0.5, color: '#ffffffb3' },
      { offset: 1, color: '#ffffff00' },
    ],
  });
  const glow = new Graphics().circle(0, 0, GHOST_GLOW.size / 2).fill(gradient);
  glow.y = GHOST_GLOW.below;
  return glow;
};

/** A ghost that flies about by itself, away from its grave. */
const createGhost = (
  art: TCharacterArt | undefined,
  body: TSceneArt | undefined,
  name: Container,
) => {
  const texture = body?.textures.values().next().value;
  if (!texture || !art || !('own' in art)) return undefined;
  const root = new Container();
  root.scale.set(BODY_SCALE);
  const trail = GHOST_TRAIL.map(({ alpha }) => {
    const copy = new Sprite(texture);
    copy.anchor.set(0.5);
    copy.alpha = alpha;
    copy.visible = false;
    return root.addChild(copy);
  });
  const { root: figure, setTime } = createGhostBody(art, texture);
  name.position.set(0, GHOST_NAME / BODY_SCALE);
  name.scale.set(1 / BODY_SCALE);
  root.addChild(createGlow(), figure, name);
  root.visible = false;
  return {
    root,
    setTime: (time: number) => {
      setTime(time);
      figure.y = Math.sin((2 * Math.PI * time) / GHOST_FLOAT.period) * GHOST_FLOAT.height;
    },
    /** Which way it flies, as a part of a pixel; undefined once it is there. */
    setCourse: (course: TPoint | undefined) => {
      if (course && course.x !== 0) figure.scale.x = course.x < 0 ? -1 : 1;
      for (const [index, copy] of trail.entries()) {
        copy.visible = course !== undefined;
        const { behind } = GHOST_TRAIL[index] ?? { behind: 0 };
        copy.position.set(-(course?.x ?? 0) * behind, -(course?.y ?? 0) * behind);
      }
    },
  };
};

/** A character on the map, with its name and health below it. */
export const createActor = (
  character: TCharacter,
  art: TCharacterArt | undefined,
  effects: TActorEffects,
) => {
  const { color } = TEAMS[character.team];
  const root = new Container();
  const { root: body, show, canLie } = createBody(art, color);

  // Frames have room above for the pieces a scarecrow flies into and the glow of a weapon.
  const monster = MONSTERS[character.monsterId ?? ''];
  const height = monster ? monster.radius * 3 : BODY.height;
  const top = -height - LABEL_GAP;
  const bar = new Graphics();
  bar.position.set(-BAR.width / 2, LABELS.bar);
  const staminaBar = new Graphics();
  staminaBar.position.set(-BAR.width / 2, LABELS.stamina);
  /** The badges of the names, once there is a picture. */
  const badges: ReturnType<typeof createScene>[] = [];
  const names: Container[] = [];
  const setBadge = (scene: TSceneArt | undefined) => {
    for (const name of names) {
      const badge = createScene(scene);
      badge.root.position.set(name.getLocalBounds().left + BADGE.left, BADGE.top);
      name.addChild(badge.root);
      badges.push(badge);
    }
  };
  const createName = () => {
    const text = new Text({
      text: character.name,
      resolution: 2,
      style: {
        fontFamily: ['TAAN', 'sans-serif'],
        fontSize: 13,
        fontWeight: '700',
        fill: 0xffffff,
        stroke: { color: 0x101020, width: 3 },
      },
    });
    text.anchor.set(0.5);
    text.y = PLATE.height / 2;
    const width = text.width + PLATE.side * 2;
    const plate = new Graphics()
      .roundRect(-width / 2, 0, width, PLATE.height, PLATE.radius)
      .fill({ color: 0x101020, alpha: 0.6 })
      .stroke({ color, width: 1.5 });
    const root = new Container();
    // Scarecrows stand too close together for more.
    root.addChild(...(monster ? [] : [plate]), text);
    names.push(root);
    return root;
  };
  const name = createName();
  name.position.set(0, LABELS.name);
  const { root: marker, setTime: setMarkerTime } = createScene(effects.marker);
  marker.y = -MARKER_HEIGHT;
  const aura = createScene(effects.aura);
  aura.root.visible = false;
  const flag = character.isCaptain ? createScene(effects.flag) : undefined;
  // Scarecrows blow up instead.
  const death = monster ? [] : [createScene(effects.grave), createScene(effects.ghost)];
  for (const part of death) part.root.visible = false;
  const statuses = Object.entries(effects.statuses).map(([status, art]) => ({
    status,
    ...createScene(art),
  }));
  // It lies, leans and looks like the body.
  const statusView = new Container();
  statusView.scale.set(BODY_SCALE);
  statusView.addChild(...statuses.map((part) => part.root));
  for (const part of statuses) part.root.visible = false;
  if (flag) root.addChild(flag.root);
  root.addChild(aura.root);
  root.addChild(body, statusView, ...death.map((part) => part.root), bar, staminaBar, name, marker);
  const ghost = monster ? undefined : createGhost(art, effects.ghostBody, createName());
  if (ghost) root.addChild(ghost.root);
  /** Where the ghost is on the map, once there is one. */
  let ghostPlace: TPoint | undefined;
  let hasLeft = false;

  const setSlope = (slope: number) => {
    // Scarecrows always stand upright.
    if (monster) return;
    body.angle = -slope;
    statusView.angle = -slope;
    aura.root.x = -AURA_HEIGHT * Math.sin((slope * Math.PI) / 180);
  };
  setSlope(character.slope);

  let animation: TAnimationName = 'idle';
  let time = 0;
  /** Never reset, so that a walk made of short steps does not start over at each one. */
  let clock = 0;
  const animate = (next: TAnimationName) => {
    // One that ends may come again before it is over.
    if (next === animation && !(next in ONCE)) return;
    animation = next;
    time = 0;
  };

  const setHealth = (health: number) => {
    bar
      .clear()
      .rect(0, 0, BAR.width, BAR.height)
      .fill(0x000000)
      .rect(1, 1, ((BAR.width - 2) * health) / character.maxHealth, BAR.height - 2)
      .fill(color);
  };
  const setFacing = (facing: number) => {
    body.scale.x = Math.abs(body.scale.y) * (facing < 0 ? -1 : 1);
    statusView.scale.x = BODY_SCALE * (facing < 0 ? -1 : 1);
  };
  const die = () => {
    if (animation === 'dead') return;
    setHealth(0);
    bar.visible = false;
    statusView.visible = false;
    aura.root.visible = false;
    staminaBar.visible = false;
    if (flag) flag.root.visible = false;
    animate('dead');
    // Without a picture of it lying down, it fades.
    body.alpha = canLie ? 1 : 0.3;
  };

  return {
    root,
    /** What the aim starts from depends on how the body lies. */
    getMuzzle: () => {
      const facing = body.scale.x < 0 ? -1 : 1;
      return getMuzzle({ x: root.x, y: root.y, facing, slope: -body.angle });
    },
    getSlope: () => -body.angle,
    /** Above the head. */
    top,
    animate,
    setHealth,
    setBadge,
    setFacing,
    setSlope,
    die,
    setCharging: (isCharging: boolean) => {
      if (isCharging) animate('charge');
      else if (animation === 'charge') animate('idle');
    },
    /** While it flies there, `course` tells which way. */
    setGhost: (place: TPoint, course?: TPoint) => {
      ghostPlace = place;
      ghost?.setCourse(course);
    },
    set: (next: TCharacter, isActive: boolean) => {
      const { x, y, facing, health, stamina, slope } = next;
      root.position.set(x, y);
      setFacing(facing);
      setSlope(slope);
      marker.visible = isActive;
      ghostPlace = next.ghost ?? undefined;
      hasLeft = next.ghost === null;
      ghost?.setCourse(undefined);
      if (health === 0) {
        die();
        return;
      }
      statusView.visible = true;
      aura.root.visible = next.charge === MAX_CHARGE;
      for (const { status, root: part } of statuses) {
        part.visible = status === 'rage' ? isEnraged(next) : status in next.statuses;
      }
      setHealth(health);
      staminaBar.clear();
      if (!monster) {
        // With what a set of clothes adds; frozen, the bar is not full.
        const full = getTurnStamina({ ...next, statuses: {} });
        staminaBar
          .rect(0, 0, BAR.width * Math.min(1, stamina / full), STAMINA_HEIGHT)
          .fill(0x7ed957);
      }
      body.alpha = 1;
      root.visible = true;
      if (flag) flag.root.visible = true;
      body.visible = true;
      for (const part of death) part.root.visible = false;
      if (ghost) ghost.root.visible = false;
      // Whoever still laughs or puts the weapon away goes on with it.
      const isBusy = animation !== 'dead' && time < (ONCE[animation] ?? 0);
      if (!isBusy) animate('idle');
    },
    update: (elapsed: number) => {
      time += elapsed;
      clock += elapsed;
      setMarkerTime(clock);
      for (const badge of badges) badge.setTime(clock);
      flag?.setTime(clock);
      if (aura.root.visible) aura.setTime(clock);
      for (const part of statuses) if (part.root.visible) part.setTime(clock);
      if (time > (ONCE[animation] ?? Infinity)) animate('idle');
      if (monster && animation === 'dead') root.visible = time < REMAINS_TIME;
      if (animation === 'dead' && time > GRAVE_DELAY && effects.grave) {
        body.visible = death.length === 0;
        const isFlying = ghost !== undefined && ghostPlace !== undefined && time > GHOST_DELAY;
        const [grave, cloud] = death;
        for (const part of death) {
          part.root.visible = true;
          part.setTime(time - GRAVE_DELAY);
        }
        if (cloud && grave) cloud.root.visible = !isFlying && !hasLeft;
        if (ghost) ghost.root.visible = isFlying;
        if (isFlying && ghostPlace) {
          ghost.root.position.set(ghostPlace.x - root.x, ghostPlace.y - root.y);
          ghost.setTime(clock);
        }
      }
      const isLooping = !(animation in ONCE);
      show(animation, isLooping ? clock : time, isLooping);
    },
  };
};

export type TActor = ReturnType<typeof createActor>;

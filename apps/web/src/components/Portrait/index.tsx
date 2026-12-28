import { collectCharacter, getMoves, STANDS, type TDyes, type TPose, type TSex } from '@taan/game';
import { useEffect, useRef } from 'react';

import type { TLook } from '@/game/outfit';
import { useLook } from '@/services/art/services';

type TPortraitProps = {
  playerId: string;
  /** What it wears of its own, by id. */
  outfit?: readonly number[] | undefined;
  dyes?: TDyes | undefined;
  /** Left out for bots; see `getSex`. */
  sex?: TSex | null | undefined;
  /** Where the feet are. */
  x: number;
  y: number;
  /** Looks left instead of right. */
  isFlipped?: boolean;
  /** Someone happy or sad stays like that; the calm move now and then. */
  mood?: keyof typeof STANDS;
};

const SIZE = { width: 200, height: 220 };
/** The feet, from the top left of the picture. */
const FEET = { x: 100, y: 170 };

/** Milliseconds between two moves of someone who stands: not too often, as the user wished. */
const REST = { min: 5000, extra: 5000 };

const draw = (
  context: CanvasRenderingContext2D,
  { parts, bones, textures }: TLook<HTMLImageElement | HTMLCanvasElement>,
  pose: TPose,
  time: number,
  restTime: number,
) => {
  context.resetTransform();
  context.clearRect(0, 0, SIZE.width, SIZE.height);
  for (const quad of collectCharacter(parts, bones, pose, time, restTime)) {
    const image = textures.get(quad.texture);
    if (!image) continue;
    const [a, b, c, d, x, y] = quad.matrix;
    const [left = 0, top = 0, right = 0, bottom = 0] = quad.rect;
    const [u0 = 0, v0 = 0, u1 = 1, v1 = 1] = quad.uv;
    context.setTransform(a, b, c, d, x + FEET.x, y + FEET.y);
    // From its middle, so that a mirrored piece stays in place.
    context.translate((left + right) / 2, (top + bottom) / 2);
    context.scale(u1 < u0 ? -1 : 1, v1 < v0 ? -1 : 1);
    context.globalAlpha = quad.alpha;
    context.globalCompositeOperation = quad.additive ? 'lighter' : 'source-over';
    const width = right - left;
    const height = bottom - top;
    context.drawImage(
      image,
      Math.min(u0, u1) * image.width,
      Math.min(v0, v1) * image.height,
      Math.abs(u1 - u0) * image.width,
      Math.abs(v1 - v0) * image.height,
      -width / 2,
      -height / 2,
      width,
      height,
    );
  }
};

/** The player's character standing. Decoration: nothing shows when there is no art. */
const Portrait: React.FC<TPortraitProps> = ({
  playerId,
  outfit,
  dyes,
  sex,
  x,
  y,
  isFlipped = false,
  mood = 'calm',
}) => {
  const look = useLook(playerId, outfit, sex, dyes);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context || !look) return undefined;
    const stand = STANDS[mood];
    const moves = mood === 'calm' ? getMoves(look.parts) : [];
    let current: { pose: TPose; from: number; to: number } | undefined;
    let request = requestAnimationFrame(function step(time) {
      if (!current || time >= current.to) {
        const isMoveOver = current?.pose !== stand;
        const move = isMoveOver ? undefined : moves[Math.floor(Math.random() * moves.length)];
        const duration = move ? move.frameDuration : REST.min + Math.random() * REST.extra;
        current = { pose: move ?? stand, from: time, to: time + duration };
      }
      // Only the clothes start over with a move: faces loop for up to 10 seconds, and would blink too often.
      const restTime = stand.start + time;
      const isResting = current.pose === stand;
      draw(context, look, current.pose, isResting ? restTime : time - current.from, restTime);
      request = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(request);
    };
  }, [look, mood]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      {...SIZE}
      className="pointer-events-none absolute block max-w-none"
      style={{
        left: x - FEET.x,
        top: y - FEET.y,
        transform: isFlipped ? 'scaleX(-1)' : undefined,
      }}
    />
  );
};

export default Portrait;

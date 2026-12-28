import { describe, expect, it } from 'vitest';

import { clampCamera, followCamera, getLayerPosition, getScreen } from '@/game/camera';
import { sampleTrack } from '@/game/sample-track';
import { getFrameIndex, getFrameRegions } from '@/game/sprite-frame';

describe('camera', () => {
  const map = { width: 2000, height: 1000 };
  const screen = { width: 1000, height: 500 };

  it('stays inside the map, and centres a map smaller than the screen', () => {
    expect(clampCamera({ x: -50, y: 900 }, map, screen)).toEqual({ x: 0, y: 500 });
    expect(clampCamera({ x: 70, y: 0 }, { width: 600, height: 1000 }, screen).x).toBe(-200);
  });

  it('brings a smaller layer to its edge together with the map', () => {
    const layer = { width: 1200, height: 600 };
    const position = getLayerPosition({ x: 1000, y: 500 }, layer, map, screen);
    expect(position).toEqual({ x: -200, y: -100 });
  });

  it('never shows more than the original screen', () => {
    expect(getScreen({ width: 2048, height: 768 })).toEqual({ scale: 2, width: 1024, height: 384 });
  });

  it('follows as fast at 30 frames per second as at 60', () => {
    const target = { x: 100, y: 0 };
    const once = followCamera({ x: 0, y: 0 }, target, 32);
    const twice = followCamera(followCamera({ x: 0, y: 0 }, target, 16), target, 16);
    expect(twice.x).toBeCloseTo(once.x);
    expect(once.x).toBeGreaterThan(0);
  });
});

describe('sampleTrack', () => {
  const read = ({ value }: { value: number }) => value;
  const keys = [
    { at: 100, value: 0 },
    { at: 200, value: 10 },
  ];

  it.each([
    [50, 0],
    [100, 0],
    [150, 5],
    [250, 10],
    [450, 5],
  ])('at %i is %i', (time, value) => {
    expect(sampleTrack(keys, 300, time, read)).toBe(value);
  });

  it('stays on the first key without a duration, and at 0 without keys', () => {
    expect(sampleTrack([{ at: 0, value: 0.2 }], 0, 999, read)).toBe(0.2);
    expect(sampleTrack([], 300, 50, read)).toBe(0);
    expect(sampleTrack([], 0, 50, read)).toBe(0);
  });
});

describe('sprite frames', () => {
  const texture = { width: 128, height: 64 };

  it('shows the last frame that has started, over and over', () => {
    const frames = [0, 50, 100].map((at) => ({ at, x: 0, y: 0 }));
    const shown = [0, 49, 50, 149, 150, 210].map((time) => getFrameIndex(frames, 150, time));
    expect(shown).toEqual([0, 0, 1, 2, 0, 1]);
    expect(getFrameIndex(frames, 0, 70)).toBe(0);
  });

  it('brings a frame past the edge back onto the texture without repeating it', () => {
    const { regions, isRepeatedX, isRepeatedY } = getFrameRegions(
      { frames: [{ at: 0, x: 0.5, y: 1.5 }], frameWidth: 0.5, frameHeight: 0.5 },
      texture,
    );
    expect(regions).toEqual([{ x: 64, y: 32, width: 64, height: 32 }]);
    expect([isRepeatedX, isRepeatedY]).toEqual([false, false]);
  });

  it('repeats a texture that is shown more than once', () => {
    const { isRepeatedX, isRepeatedY } = getFrameRegions(
      { frames: [{ at: 0, x: 0, y: 0 }], frameWidth: 1.5, frameHeight: 1 },
      texture,
    );
    expect([isRepeatedX, isRepeatedY]).toEqual([true, false]);
  });
});

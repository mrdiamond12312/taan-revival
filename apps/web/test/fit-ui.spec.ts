import { expect, it } from 'vitest';

import { fitMatch, placeControls } from '@/helpers/fit-ui';

const fit = (width: number, height: number, isTouch: boolean, maxScale = 1) =>
  fitMatch({ width, height, rulerHeight: 32, isTouch, maxScale });

it('keeps the whole match on a computer', () => {
  expect(fit(1920, 1080, false)).toEqual({ scale: 1, height: 768 });
  expect(fit(1000, 400, false)).toEqual({ scale: 0.5, height: 768 });
  expect(fit(1920, 1000, false, Infinity)).toEqual({ scale: 1.25, height: 768 });
});

it('draws it larger on a phone held sideways, and shows less of its height', () => {
  const { scale, height } = fit(844, 390, true);
  expect(scale).toBeCloseTo(0.762);
  expect(height).toBe(480);
  // As wide as an old phone, and shorter than the ruler and the screen together.
  expect(fit(640, 360, true)).toEqual({ scale: 0.625, height: 544 });
});

it('shows all of it on a phone held upright', () => {
  expect(fit(512, 900, true)).toEqual({ scale: 0.5, height: 768 });
});

it('puts the controls under the match only where there is room for them', () => {
  const place = (width: number, height: number) =>
    placeControls(fit(width, height, true), height, 32);
  // Upright: in the middle of the space below, which begins under the ruler.
  expect(place(390, 844)).toBeCloseTo(50.6, 1);
  // Sideways, and on a nearly square screen: right above the panel, over the map.
  expect(place(844, 390)).toBeCloseTo(103.6, 1);
  expect(place(768, 700)).toBeCloseTo(152);
});

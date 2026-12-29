import { expect, it } from 'vitest';

import { getSex, PART, pickOutfit, putOn, suggestOutfit, tryOn, type TOutfit } from '../src';

const make = (id: number, type: number): TOutfit => ({
  id,
  name: '',
  type,
  sex: 0,
  types: [type],
  level: 1,
  price: 100,
});
const outfits = [
  make(1, PART.clothes),
  make(2, PART.hair),
  make(3, PART.hat),
  make(4, PART.hat),
  make(5, PART.costume),
];

it('keeps clothes, hair and face below what a player wears, and a costume on top', () => {
  for (let id = 0; id < 30; id++) {
    const look = pickOutfit(String(id), outfits, [5, 3]);
    expect(look).toEqual([getSex(String(id)) === 1 ? 'male' : 'female', '1', '2', '3', '5']);
    expect(pickOutfit(String(id), outfits, [])).toEqual(pickOutfit(String(id), outfits));
  }
});

it('suggests one of every kind but a costume to a new player', () => {
  const kinds = [PART.head, PART.eye, PART.mouth, PART.glasses, PART.ear, PART.face];
  const all = [
    ...outfits,
    ...kinds.map((type) => make(10 + type, type)),
    { ...make(6, PART.hat), sex: 2 as const },
  ];
  for (let id = 0; id < 30; id++) {
    const suggested = suggestOutfit(String(id), all, 1);
    const types = suggested.map((itemId) => all.find((o) => o.id === itemId)?.type ?? 0);
    expect(types.sort()).toEqual([PART.clothes, PART.hair, PART.hat, ...kinds].sort());
    expect(suggested).not.toContain(6);
    expect(suggestOutfit(String(id), all, 1)).toEqual(suggested);
  }
});

it('puts on one item of each type', () => {
  expect(putOn([1, 3], make(4, PART.hat), outfits)).toEqual([1, 4]);
  expect(putOn([4], make(4, PART.hat), outfits)).toEqual([4]);
});

it('shows what is tried on over a costume that hides it', () => {
  const costume = { ...make(5, PART.costume), types: [PART.clothes, PART.hair] };
  const all = [...outfits.slice(0, 4), costume];
  const [clothes, hair, hat] = all as [TOutfit, TOutfit, TOutfit];
  expect(tryOn([5, 4], [hair], all)).toEqual([4, 2]);
  expect(tryOn([5], [hat], all)).toEqual([5, 3]);
  expect(tryOn([], [clothes, hair, hat, costume], all)).toEqual([1, 2, 3, 5]);
});

it('gives a player the body and the clothes of the sex they chose', () => {
  const both = [
    { ...make(6, PART.clothes), sex: 1 as const },
    { ...make(7, PART.clothes), sex: 2 as const },
  ];
  for (let id = 0; id < 10; id++) {
    expect(pickOutfit(String(id), both, [], 1)).toEqual(['male', '6']);
    expect(pickOutfit(String(id), both, [], 2)).toEqual(['female', '7']);
  }
});

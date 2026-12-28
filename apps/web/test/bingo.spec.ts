import type { TBingoCard, TEquipment } from '@taan/game';
import { expect, it } from 'vitest';

import { pickCell } from '@/components/BingoDialog/helpers/pick-cell';
import { describeAbility, describeJewelry } from '@/helpers/describe-ability';
import { getOffers } from '@/pages/shop/helpers/get-offers';

const card: TBingoCard = {
  id: 7,
  name: '',
  about: '',
  level: 1,
  price: 200,
  size: 3,
  lines: 1,
  sex: 0,
  cells: Array.from({ length: 9 }, (_, index) =>
    index === 8 ? { kind: 'ring', itemId: 915 } : { kind: 'gem', itemId: 906 },
  ),
  rewards: [],
};

it('puts a gem where a line is the closest to full', () => {
  expect(pickCell(card, [3, 4], 906)).toBe(5);
  expect(pickCell(card, [0, 4], 915)).toBe(8);
  expect(pickCell(card, [8], 915)).toBeUndefined();
  expect(pickCell(card, [], 907)).toBeUndefined();
});

it('writes the numbers of an ability into its text', () => {
  const texts = { 7: 'Phạm vi %+3.f%%', 13: 'Lực chống đỡ %+3.2f' };
  expect(describeAbility(texts, { type: 7, from: 5, to: 10 })).toBe('Phạm vi +5 ~ +10%');
  expect(describeAbility(texts, { type: 7, value: -20 })).toBe('Phạm vi -20%');
  expect(describeAbility(texts, { type: 13, value: 0.06 })).toBe('Lực chống đỡ +0.06');
  expect(describeAbility(texts, { type: 99, value: 1 })).toBe('');
});

it('rates what a ring of someone does', () => {
  const groups = [[{ type: 7, from: 5, to: 25 }]];
  const jewelry = [{ id: 986, name: '', level: 1, type: 25, abilities: groups }];
  const equipment = { texts: { 7: 'Phạm vi %+3.f%%' }, grades: {}, jewelry };
  expect(describeJewelry(equipment, 986, [{ type: 7, value: 24 }])).toEqual(['Phạm vi +24% ( S )']);
  // Until the tables are there.
  expect(describeJewelry(undefined, 986, [{ type: 7, value: 24 }])).toEqual(['']);
});

it('sells only what has a price, new things first', () => {
  const goods = { level: 1, price: 100 };
  const outfit = { type: 10, sex: 0, types: [10] } as const;
  const equipment: TEquipment = {
    texts: {},
    grades: {},
    jewelry: [{ id: 915, name: 'ring', level: 1, type: 25, abilities: [] }],
  };
  const offers = getOffers(
    [
      { ...goods, ...outfit, types: [10], id: 1, name: 'old' },
      { ...goods, ...outfit, types: [10], id: 2, name: 'fresh', badge: 'new' },
    ],
    equipment,
    { cards: [card], gems: [] },
  );
  expect(offers.map(({ key }) => key)).toEqual(['outfit-2', 'outfit-1', 'card-7']);
});

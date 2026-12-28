import type { TMode } from '@taan/game';

import type { TText } from '@/helpers/translate';

export const MODE_LABELS = {
  item: 'With items',
  captain: 'Captain, with items',
  notem: 'Without items',
  'cap-notem': 'Captain, without items',
  mission: 'With items',
} as const satisfies Record<TMode, TText>;

import type { MEDALS } from '@taan/game';

import type { TText } from '@/helpers/translate';

export const MEDAL_NAMES = {
  damage: 'Damage medals',
  kills: 'Kill medals',
  assists: 'Assist medals',
} satisfies Record<(typeof MEDALS)[number], TText>;

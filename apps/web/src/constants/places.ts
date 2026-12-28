import type { TFriend } from '@taan/game';

import { t } from '@/helpers/translate';

export const PLACES = {
  lobby: t('In the lobby'),
  room: t('In a room'),
  match: t('In a match'),
  offline: t('Offline'),
} satisfies Record<TFriend['place'], string>;

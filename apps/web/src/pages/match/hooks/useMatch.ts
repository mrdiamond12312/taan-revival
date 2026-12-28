import { getForm } from '@taan/game';

import type { TRosterPlayer } from '@/pages/match/components/MatchBoard/helpers/createMatchScene';
import { useProfile } from '@/services/auth/services';
import { useMapScene } from '@/services/maps/services';
import { useSession } from '@/services/session/services';

export const useMatch = () => {
  const profile = useProfile();
  const update = useSession().data?.match;
  const map = useMapScene(update?.state.mapId);
  const roster = update?.state.characters
    .filter(({ monsterId }) => !monsterId)
    .map(({ id, weaponId, abilities, outfit = [], dyes, sex }): TRosterPlayer => ({
      id,
      weaponId,
      form: getForm(abilities, weaponId),
      outfit,
      dyes,
      sex,
    }))
    .toSorted((a, b) => (a.id < b.id ? -1 : 1));
  return {
    playerId: profile.data && String(profile.data.id),
    update,
    players: roster && JSON.stringify(roster),
    map: map.data,
    error: map.error,
  };
};

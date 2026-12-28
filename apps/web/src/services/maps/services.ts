import { skipToken, useQuery } from '@tanstack/react-query';

import { API_ENDPOINTS } from '@/services/maps/api-path';
import { getMapIds, getMapScene } from '@/services/maps/api-services';

export const useMapIds = () =>
  useQuery({ queryKey: [API_ENDPOINTS.MAPS], queryFn: getMapIds, staleTime: Infinity });

export const useMapScene = (mapId: string | undefined) =>
  useQuery({
    queryKey: [API_ENDPOINTS.MAP, mapId],
    queryFn: mapId ? () => getMapScene(mapId) : skipToken,
    staleTime: Infinity,
  });

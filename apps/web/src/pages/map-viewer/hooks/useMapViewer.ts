import { useState } from 'react';
import { generatePath, useNavigate, useParams } from 'react-router';

import { PATH } from '@/constants/path';
import { useMapIds, useMapScene } from '@/services/maps/services';

export const useMapViewer = () => {
  const { mapId: routeMapId } = useParams();
  const navigate = useNavigate();
  const [isTerrainShown, setIsTerrainShown] = useState(false);
  const [areSpawnsShown, setAreSpawnsShown] = useState(false);

  const mapIds = useMapIds();
  const mapId = routeMapId ?? mapIds.data?.[0];
  const scene = useMapScene(mapId);

  const selectMap = (nextMapId: string) => {
    void navigate(generatePath(PATH.MAP, { mapId: nextMapId }));
  };

  return {
    mapId,
    mapOptions: mapIds.data?.map((id) => ({ label: id, value: id })),
    scene: scene.data,
    error: mapIds.error ?? scene.error,
    selectMap,
    isTerrainShown,
    setIsTerrainShown,
    areSpawnsShown,
    setAreSpawnsShown,
  };
};

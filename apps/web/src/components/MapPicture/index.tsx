import { useState } from 'react';

import { getMapName } from '@/constants/map-names';
import { getUiUrl } from '@/constants/ui-art';

type TMapPictureProps = {
  mapId: string;
  /** Only missions have a poster. */
  kind: 'picture' | 'name' | 'poster';
  style?: React.CSSProperties;
};

/** The original's picture or name plate of a map or a mission. A few maps have none: then its name shows. */
const MapPicture: React.FC<TMapPictureProps> = ({ mapId, kind, style }) => {
  const [missingId, setMissingId] = useState<string>();
  if (missingId === mapId) {
    return (
      <span className="grid size-full place-items-center truncate" style={style}>
        {getMapName(mapId)}
      </span>
    );
  }
  return (
    <img
      src={getUiUrl(`maps/${mapId}-${kind}`)}
      alt={getMapName(mapId)}
      draggable={false}
      className={`block size-full ${kind === 'picture' ? 'object-cover' : 'object-contain object-left'}`}
      style={style}
      onError={() => {
        setMissingId(mapId);
      }}
    />
  );
};

export default MapPicture;

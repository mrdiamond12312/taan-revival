import { Alert, Checkbox, Select } from 'antd';

import MapStage from '@/components/MapStage';
import { t, translateMessage } from '@/helpers/translate';
import { useMapViewer } from '@/pages/map-viewer/hooks/useMapViewer';

const MapViewer: React.FC = () => {
  const {
    mapId,
    mapOptions,
    scene,
    error,
    selectMap,
    isTerrainShown,
    setIsTerrainShown,
    areSpawnsShown,
    setAreSpawnsShown,
  } = useMapViewer();

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-4 px-6 py-2">
        <Select
          aria-label={t('Map')}
          className="w-48"
          showSearch
          value={mapId}
          options={mapOptions}
          onChange={selectMap}
        />
        <Checkbox
          checked={isTerrainShown}
          onChange={(event) => {
            setIsTerrainShown(event.target.checked);
          }}
        >
          {t('Terrain (orange breaks, blue does not)')}
        </Checkbox>
        <Checkbox
          checked={areSpawnsShown}
          onChange={(event) => {
            setAreSpawnsShown(event.target.checked);
          }}
        >
          {t('Spawn points')}
        </Checkbox>
        <span>{t('Drag, or focus the map and use the arrow keys')}</span>
      </div>
      {error && (
        <Alert
          type="error"
          showIcon
          title={translateMessage(error.message)}
          description={t('If the maps are not converted yet, run: npm run assets:maps')}
        />
      )}
      <div className="min-h-0 flex-1 bg-leather">
        {scene && (
          <MapStage
            key={scene.id}
            scene={scene}
            isTerrainShown={isTerrainShown}
            areSpawnsShown={areSpawnsShown}
          />
        )}
      </div>
    </div>
  );
};

export default MapViewer;

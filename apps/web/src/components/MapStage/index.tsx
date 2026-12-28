import type { TMapScene } from '@taan/game';
import { Alert } from 'antd';

import { useMapStage } from '@/components/MapStage/hooks/useMapStage';

export type TMapStageProps = {
  scene: TMapScene;
  isTerrainShown?: boolean;
  areSpawnsShown?: boolean;
};

const MapStage: React.FC<TMapStageProps> = (props) => {
  const { containerRef, error, onPointerDown, onPointerMove, onKeyDown } = useMapStage(props);

  if (error) return <Alert type="error" showIcon title={error} />;

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={`Map ${props.scene.id}`}
      tabIndex={0}
      className="h-full cursor-grab touch-none overflow-hidden active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    />
  );
};

export default MapStage;

import type { TMapScene, TMatchState } from '@taan/game';
import { useId } from 'react';

import { TEAMS } from '@/constants/team';
import { getUiUrl } from '@/constants/ui-art';
import { SCREEN } from '@/helpers/fit-ui';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { getTerrainUrl } from '@/services/maps/api-services';

type TMinimapProps = {
  map: TMapScene;
  state: TMatchState;
  playerId: string;
  /** Marks what the screen shows. The scene moves it. */
  viewRef: React.Ref<SVGRectElement>;
  /** Shows another place on the map, by its middle. */
  onLook: (x: number, y: number) => void;
};

const WIDTH = 232;
const DOT = 3;

/** The ground with its holes, and where everyone and every box is. */
const Minimap: React.FC<TMinimapProps> = ({ map, state, playerId, viewRef, onLook }) => {
  const { id, width, height } = map;
  const maskId = useId();
  const scale = width / WIDTH;
  const look = ({ currentTarget, clientX, clientY }: React.PointerEvent<SVGSVGElement>) => {
    const toMap = currentTarget.getScreenCTM()?.inverse();
    if (!toMap) return;
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(toMap);
    onLook(x, y);
  };
  return (
    <div className="border border-[#2a4a9a] bg-[#1c3f9acc]" style={place(790, 1, WIDTH)}>
      <img src={getUiUrl('minimap-title')} alt="" className="block" />
      <svg
        role="img"
        aria-label={t('Map')}
        viewBox={`0 0 ${width} ${height}`}
        className="block max-h-40 w-full cursor-pointer touch-none bg-linear-to-b from-[#3f68c8cc] to-[#dbe7ffcc]"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          look(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons === 1) look(event);
        }}
      >
        <mask id={maskId}>
          <rect width={width} height={height} fill="#fff" />
          {state.craters.map(({ x, y, lift, radiusX, radiusY }, index) => (
            <ellipse key={index} cx={x} cy={y - lift} rx={radiusX} ry={radiusY} />
          ))}
        </mask>
        <image
          href={getTerrainUrl(id)}
          width={width}
          height={height}
          mask={`url(#${maskId})`}
          className="brightness-0"
          opacity={0.85}
        />
        {state.boxes.map((box) => (
          <circle key={box.id} cx={box.x} cy={box.y} r={DOT * scale * 0.7} fill="#ffd666" />
        ))}
        {state.characters
          .filter(({ health }) => health > 0)
          .map((character) => (
            <circle
              key={character.id}
              cx={character.x}
              cy={character.y - DOT * scale}
              r={DOT * scale}
              fill={TEAMS[character.team].color}
              stroke={character.id === playerId ? '#fff' : '#000'}
              strokeWidth={scale * 1.5}
            />
          ))}
        {state.characters.map(
          ({ id: characterId, ghost, team }) =>
            ghost && (
              <circle
                key={characterId}
                cx={ghost.x}
                cy={ghost.y}
                r={DOT * scale * 0.8}
                fill="#ffffffaa"
                stroke={characterId === playerId ? '#fff' : TEAMS[team].color}
                strokeWidth={scale * 1.5}
              />
            ),
        )}
        <rect
          ref={viewRef}
          width={SCREEN.width}
          height={SCREEN.height}
          fill="#ffffff33"
          stroke="#ffffffaa"
          strokeWidth={scale}
        />
      </svg>
    </div>
  );
};

export default Minimap;

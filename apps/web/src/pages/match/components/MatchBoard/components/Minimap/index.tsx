import type { TMapScene, TMatchState } from '@taan/game';
import { useState } from 'react';

import GameButton from '@/components/GameButton';
import { getUiUrl } from '@/constants/ui-art';
import { SCREEN } from '@/helpers/fit-ui';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { drawDots } from '@/pages/match/components/MatchBoard/helpers/draw-dots';

type TMinimapRefs = {
  /** Marks what the screen shows, by `--x`, `--y` and `--height`. */
  viewRef: React.Ref<HTMLDivElement>;
  /** The ground with its holes. */
  groundRef: React.Ref<HTMLCanvasElement>;
  /** What flies, in map pixels, as `drawDots` writes them. */
  missilesRef: React.Ref<SVGPathElement>;
};

type TMinimapProps = TMinimapRefs & {
  map: TMapScene;
  state: TMatchState;
  playerId: string;
  /** Shows another place on the map, by its middle. */
  onLook: (x: number, y: number) => void;
};

/** The middle one is measured in the original; what its + and - change it to is a guess:
 * wider would cover the button of the options. */
const WIDTHS = [146, 218, 246] as const;
/** As high as the picture behind it. Never seen in the original with a map this high. */
const MAX_HEIGHT = 256;
/** Where the panel ends on the right, without its frame of 2 pixels. */
const RIGHT = 1021;
/** In pixels of the minimap. The original draws its dots a little smaller than their pictures. */
const DOT = 6;
const RING = 13;
const SPOT = 2;
/** The edges of the picture of the view fade inwards where it is stretched. */
const GLOW = '#ffffff29, transparent 4.2%, transparent 95.8%, #ffffff29';
const COLORS = { 1: 'red', 2: 'blue' } as const;

const Minimap: React.FC<TMinimapProps> = ({
  map,
  state,
  playerId,
  viewRef,
  groundRef,
  missilesRef,
  onLook,
}) => {
  const [size, setSize] = useState(1);
  const scale = Math.min((WIDTHS[size] ?? WIDTHS[1]) / map.width, MAX_HEIGHT / map.height);
  const width = Math.round(map.width * scale);
  const height = Math.ceil(map.height * scale);
  const look = ({ currentTarget, clientX, clientY }: React.PointerEvent<HTMLDivElement>) => {
    const box = currentTarget.getBoundingClientRect();
    onLook(
      ((clientX - box.left) / box.width) * map.width,
      ((clientY - box.top) / box.height) * map.height,
    );
  };
  const spots = { fill: 'none', strokeWidth: SPOT / scale, strokeLinecap: 'square' } as const;

  return (
    <div style={place(RIGHT - width - 2, 1, width + 4)}>
      <div
        className="h-[13px]"
        style={{
          // Only its middle is stretched.
          borderImage: `url(${getUiUrl('minimap-title')}) 0 25 fill / 0 25px`,
          borderStyle: 'solid',
          borderWidth: 0,
        }}
      />
      <GameButton
        art="minimap-larger"
        label={t('Larger map')}
        className="after:absolute after:-inset-y-1 after:inset-x-0"
        style={place(width - 23, 4, 8, 8)}
        disabled={size === WIDTHS.length - 1}
        onClick={() => {
          setSize(size + 1);
        }}
      />
      <GameButton
        art="minimap-smaller"
        label={t('Smaller map')}
        className="after:absolute after:-inset-y-1 after:inset-x-0"
        style={place(width - 12, 4, 8, 8)}
        disabled={size === 0}
        onClick={() => {
          setSize(size - 1);
        }}
      />
      <div className="border border-[#99999966]">
        <div className="border border-[#00000066]">
          <div
            role="img"
            aria-label={t('Map')}
            className="relative cursor-pointer touch-none"
            style={{ width, height, backgroundImage: `url(${getUiUrl('minimap-background')})` }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              look(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons === 1) look(event);
            }}
          >
            <canvas ref={groundRef} width={width} height={height} className="absolute inset-0" />
            <div
              ref={viewRef}
              className="absolute border border-[#ffffff7a] bg-[#bfffd233] bg-clip-padding outline outline-[#00408e66]"
              style={{
                left: `calc(var(--x, 0) * ${scale}px)`,
                top: `calc(var(--y, 0) * ${scale}px)`,
                width: SCREEN.width * scale,
                height: `calc(var(--height, ${SCREEN.height}) * ${scale}px + 1px)`,
                backgroundImage: `linear-gradient(to right, ${GLOW}), linear-gradient(${GLOW})`,
              }}
            />
            <svg width={width} height={height} className="absolute inset-0 overflow-visible">
              <g transform={`scale(${scale})`} shapeRendering="crispEdges">
                <path className="minimap-box" d={drawDots(state.boxes)} {...spots} />
                <path ref={missilesRef} className="minimap-missile" {...spots} />
              </g>
              {state.characters.map(({ id, health, ghost, team, x, y }) => {
                const at = health > 0 ? { x, y } : ghost;
                if (!at) return null;
                const [left, top] = [at.x * scale, at.y * scale];
                const art = `minimap-${COLORS[team]}`;
                return (
                  <g key={id}>
                    {id === playerId && (
                      <image
                        href={getUiUrl(`${art}-me`)}
                        className="minimap-me"
                        x={left - RING / 2}
                        y={top - RING / 2}
                        width={RING}
                        height={RING}
                      />
                    )}
                    <image
                      href={getUiUrl(`${art}-${health > 0 ? 'live' : 'ghost'}`)}
                      x={left - DOT / 2}
                      y={top - DOT / 2}
                      width={DOT}
                      height={DOT}
                    />
                    {id === state.activeId && health > 0 && (
                      <image
                        href={getUiUrl(`${art}-turn`)}
                        x={left - 4}
                        y={top - 7.5}
                        width={8}
                        height={4.4}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Minimap;

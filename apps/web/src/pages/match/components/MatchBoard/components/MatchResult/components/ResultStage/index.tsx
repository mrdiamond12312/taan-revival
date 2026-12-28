import { type Application, Assets, Container, Sprite, type Texture } from 'pixi.js';
import { useCallback } from 'react';

import { getUiUrl } from '@/constants/ui-art';
import { createSprites } from '@/game/createSprites';
import { usePixiStage } from '@/game/usePixiStage';
import { place } from '@/helpers/place';
import { loadScene } from '@/pages/match/components/MatchBoard/helpers/loadArt';

type TResultStageProps = {
  left?: 'win' | 'lose';
  right?: 'win' | 'lose';
};

/** Where the middle of each scene is on the screen, from pictures of the original. */
const MIDDLES = { left: 270, right: 742, win: 596, lose: 603 };

/**
 * What the characters stand in, moving. Decoration: without art only the paper is there.
 * It fills the screen, as fireworks fly up behind the cards, and hides whatever comes before it.
 */
const ResultStage: React.FC<TResultStageProps> = ({ left, right }) => {
  const create = useCallback(
    async (app: Application) => {
      const root = new Container();
      root.addChild(new Sprite(await Assets.load<Texture>(getUiUrl('bg-result'))));
      const sides = [
        { scene: left, x: MIDDLES.left },
        { scene: right, x: MIDDLES.right },
      ];
      for (const { scene, x } of sides) {
        if (!scene) continue;
        const art = await loadScene('effects/result', scene);
        const sprites = createSprites(art.sprites, (name) => art.textures.get(name));
        sprites.root.position.set(x, MIDDLES[scene]);
        root.addChild(sprites.root);
        let time = 0;
        app.ticker.add(({ elapsedMS }) => {
          time += elapsedMS;
          sprites.setTime(time);
        });
      }
      // The pictures stay loaded, as every match ends here.
      return { root, destroy: () => undefined };
    },
    [left, right],
  );
  const { containerRef } = usePixiStage(create);
  return (
    <div
      ref={containerRef}
      aria-hidden
      className="pointer-events-none"
      style={place(0, 0, 1024, 768)}
    />
  );
};

export default ResultStage;

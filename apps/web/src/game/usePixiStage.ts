import { Application, type Container } from 'pixi.js';
import { useEffect, useRef, useState } from 'react';

type TStage = {
  root: Container;
  /** Called after the application is gone, to free what it does not own. */
  destroy: () => void;
};

/** And not `true`: that also frees what every other application on the page still draws with. */
const REMOVE_VIEW = { removeView: true };

/** Runs a Pixi application in `containerRef`. `create` must be stable: a new one starts over. */
export const usePixiStage = <T extends TStage>(create: (app: Application) => Promise<T>) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<T>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let isCancelled = false;
    let stop: (() => void) | undefined;
    const start = async () => {
      const app = new Application();
      await app.init({
        resizeTo: container,
        autoDensity: true,
        // More cannot be seen on a phone, and is slow there.
        resolution: Math.min(window.devicePixelRatio, 2),
      });
      let nextStage: T;
      try {
        nextStage = await create(app);
      } catch (reason) {
        app.destroy(REMOVE_VIEW, { children: true });
        throw reason;
      }
      // Effects cannot be awaited, so an unmount during loading is cleaned up here.
      if (isCancelled) {
        app.destroy(REMOVE_VIEW, { children: true });
        return;
      }
      app.stage.addChild(nextStage.root);
      container.appendChild(app.canvas);
      const observer = new ResizeObserver(() => {
        app.resize();
      });
      observer.observe(container);
      stop = () => {
        observer.disconnect();
        app.destroy(REMOVE_VIEW, { children: true });
        nextStage.destroy();
      };
      setStage(nextStage);
    };
    start().catch((reason: unknown) => {
      if (!isCancelled) setError(reason instanceof Error ? reason.message : String(reason));
    });

    return () => {
      isCancelled = true;
      if (!stop) return;
      stop();
      setStage(undefined);
    };
  }, [create]);

  return { containerRef, stage, error };
};

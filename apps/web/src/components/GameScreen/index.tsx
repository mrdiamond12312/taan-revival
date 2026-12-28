import { useEffect, useState } from 'react';

import { getUiUrl } from '@/constants/ui-art';
import { loadScreen } from '@/helpers/load-art';

type TGameScreenProps = {
  art?:
    | 'bg-login'
    | 'bg-character'
    | 'bg-lobby'
    | 'bg-shop'
    | 'bg-room'
    | 'bg-loading'
    | 'bg-match-loading'
    | 'bg-result';
  children: React.ReactNode;
};

/** One of the original's 1024x768 screens, with edges that went through a war. */
const GameScreen: React.FC<TGameScreenProps> = ({ art, children }) => {
  const [isReady, setIsReady] = useState(false);
  useEffect(() => {
    void loadScreen(art).then(() => {
      setIsReady(true);
    });
  }, [art]);
  return (
    // The fade begins when there is something to see. Until then it is dark, as it begins.
    <div
      className={`relative h-full overflow-hidden ${isReady ? 'animate-screen-in' : 'brightness-0'}`}
    >
      <div
        className="absolute top-1/2 left-1/2 h-[var(--screen-height,768px)] w-[1024px] -translate-1/2 scale-(--ui-scale) bg-cover text-sm text-ink shadow-[0_0_30px_rgb(0_0_0/50%)]"
        style={{ backgroundImage: art && `url(${getUiUrl(art)})` }}
      >
        <div
          aria-hidden
          className="burnt-edge absolute -inset-x-2 -top-2 bottom-[calc(-8px-var(--ruler-height,0px))] -z-10"
        />
        {children}
      </div>
    </div>
  );
};

export default GameScreen;

import { useSyncExternalStore } from 'react';

const subscribe = (listener: () => void) => {
  document.addEventListener('fullscreenchange', listener);
  return () => {
    document.removeEventListener('fullscreenchange', listener);
  };
};
const readFullscreen = () => document.fullscreenElement !== null;
const toggleFullscreen = () => {
  const change = readFullscreen()
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  // A browser may refuse: the box then stays as it was.
  change.catch(() => undefined);
};

/** The browser leaves it by itself with Escape, or when the page is loaded again. */
export const useFullscreen = () => ({
  isFullscreen: useSyncExternalStore(subscribe, readFullscreen),
  toggleFullscreen,
});

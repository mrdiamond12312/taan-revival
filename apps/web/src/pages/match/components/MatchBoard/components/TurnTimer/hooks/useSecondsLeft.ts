import { useEffect, useState } from 'react';

const getSecondsLeft = (endsAt: number, now: number) =>
  Math.max(0, Math.ceil((endsAt - now) / 1000));

/** Stands still when `stoppedAt` is given. */
export const useSecondsLeft = (endsAt: number, stoppedAt?: number) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return getSecondsLeft(endsAt, stoppedAt ?? now);
};

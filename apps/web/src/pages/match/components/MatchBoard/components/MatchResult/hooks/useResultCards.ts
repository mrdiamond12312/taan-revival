import { useEffect, useEffectEvent, useState } from 'react';

import { useSession } from '@/services/session/services';

/** How long the table stays before the cards take its place, from a video of the original. */
const TABLE_TIME = 10_000;

/** To see the cards once everyone has one: the server gives those who picked none theirs. */
const TURNED_TIME = 4000;

/** First the table, then the cards, if the server gave some, and then back to the room. */
export const useResultCards = (onClose: () => void) => {
  const cards = useSession().data?.cards;
  const [isPicking, setIsPicking] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsPicking(true);
    }, TABLE_TIME);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const close = useEffectEvent(onClose);
  const endsAt = cards?.endsAt;
  useEffect(() => {
    if (!isPicking) return undefined;
    const wait = endsAt === undefined ? 0 : Math.max(0, endsAt - Date.now()) + TURNED_TIME;
    const timer = setTimeout(() => {
      close();
    }, wait);
    return () => {
      clearTimeout(timer);
    };
  }, [isPicking, endsAt]);
  return { cards, isPicking };
};

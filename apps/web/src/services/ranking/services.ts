import type { TRankingQuery } from '@taan/game';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { getRanking } from '@/services/ranking/api-services';

/** An error when nobody is found. */
export const useRanking = (query: TRankingQuery) =>
  useQuery({
    queryKey: ['ranking', query],
    queryFn: () => getRanking(query),
    placeholderData: keepPreviousData,
    retry: false,
  });

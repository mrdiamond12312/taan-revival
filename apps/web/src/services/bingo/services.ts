import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useProfile } from '@/services/auth/services';
import { API_ENDPOINTS } from '@/services/bingo/api-path';
import {
  claimReward,
  deleteCard,
  fillCell,
  getBingo,
  type TBingo,
} from '@/services/bingo/api-services';
import { API_ENDPOINTS as WARDROBE_ENDPOINTS } from '@/services/wardrobe/api-path';

/** The player's cards, and gems to fill them with. */
export const useBingo = () => {
  const userId = useProfile().data?.id;
  return useQuery({
    queryKey: [API_ENDPOINTS.BINGO, userId],
    queryFn: getBingo,
    enabled: userId !== undefined,
  });
};

const useBingoChange = <T>(change: (body: T) => Promise<TBingo>) => {
  const queryClient = useQueryClient();
  const userId = useProfile().data?.id;
  return useMutation({
    mutationFn: change,
    meta: { isErrorShown: true },
    onSuccess: (bingo) => {
      queryClient.setQueryData([API_ENDPOINTS.BINGO, userId], bingo);
    },
    // Rings and rewards come from the wardrobe, and go there.
    onSettled: () => queryClient.invalidateQueries({ queryKey: [WARDROBE_ENDPOINTS.WARDROBE] }),
  });
};

export const useDeleteCard = () => useBingoChange(deleteCard);
export const useFillCell = () => useBingoChange(fillCell);
export const useClaimReward = () => useBingoChange(claimReward);

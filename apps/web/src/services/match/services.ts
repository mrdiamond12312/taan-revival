import { useMutation } from '@tanstack/react-query';

import { pickCard, sendAction } from '@/services/match/api-services';

/** The result comes to everyone in the match, through the session. */
export const useMatchAction = () => useMutation({ mutationFn: sendAction });

/** Everyone in the room sees it turn, through the session. */
export const usePickCard = () => useMutation({ mutationFn: pickCard });

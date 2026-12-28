import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';

import { SESSION_KEY, SESSION_OPTIONS } from '@/services/session/services';

const isSeenTwice = (options: object) => {
  const queryClient = new QueryClient();
  queryClient.setQueryDefaults(SESSION_KEY, options);
  const [first, second] = [1, 2].map(() =>
    queryClient.setQueryData(SESSION_KEY, { room: null, match: { events: [] } }),
  );
  return first !== second;
};

it('takes two updates that say the same as two, which is not the default', () => {
  expect(isSeenTwice({})).toBe(false);
  expect(isSeenTwice(SESSION_OPTIONS)).toBe(true);
});

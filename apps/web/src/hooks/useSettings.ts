import { useSyncExternalStore } from 'react';

import { getSettings, watchSettings } from '@/helpers/settings';

/** What the player chose in the options, for every page and the next visit. */
export const useSettings = () => useSyncExternalStore(watchSettings, getSettings);

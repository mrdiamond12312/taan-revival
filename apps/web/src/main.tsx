import {
  MutationCache,
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';

import { fitUi } from '@/helpers/fit-ui';
import { notify } from '@/helpers/notify';
import { language } from '@/helpers/translate';
import { watchClicks } from '@/helpers/ui-sounds';
import { CHAT_KEY } from '@/services/chat/lines';
import { LOBBY_PLAYERS_KEY } from '@/services/rooms/api-path';
import { SESSION_KEY, SESSION_OPTIONS } from '@/services/session/services';

import { router } from '@configs/routes';

import '@/global.css';

// Not the default `setTimeout`: in a hidden tab it is up to a second late, and updates get lost.
notifyManager.setScheduler(queueMicrotask);

const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (error, _variables, _result, mutation) => {
      if (!mutation.meta?.isErrorShown) notify.error(error.message);
    },
  }),
});
queryClient.setQueryDefaults(SESSION_KEY, SESSION_OPTIONS);
// Nothing shows the chat in the shop or while a match loads, which must not forget it.
queryClient.setQueryDefaults(CHAT_KEY, { gcTime: Infinity });
// Nor these in a room, until someone is invited.
queryClient.setQueryDefaults(LOBBY_PLAYERS_KEY, { gcTime: Infinity });

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

fitUi();
watchClicks();
document.documentElement.lang = language;

/** The original's parchment, ink and leather, for what antd draws. */
const theme = {
  token: {
    fontFamily: "'TAAN', system-ui, sans-serif",
    colorPrimary: '#a84c0c',
    colorInfo: '#a84c0c',
    colorText: '#4a2c12',
    colorTextHeading: '#4a2c12',
    colorTextDescription: '#6b4520',
    colorTextPlaceholder: '#8a6540',
    colorBgContainer: '#fdf3d8',
    colorBgElevated: '#f8e6ba',
    colorBgSpotlight: '#2b1608',
    colorTextLightSolid: '#fff3d6',
    colorBorder: '#a9743a',
    colorInfoBg: '#f8e6ba',
    colorInfoBorder: '#a9743a',
    colorWarningBg: '#fbdc8e',
    colorWarningBorder: '#c98a1b',
    colorErrorBg: '#f8d3b4',
    colorErrorBorder: '#b8321c',
    borderRadius: 6,
  },
};

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={theme} locale={language === 'vi' ? viVN : undefined}>
        <RouterProvider router={router} />
      </ConfigProvider>
    </QueryClientProvider>
  </StrictMode>,
);

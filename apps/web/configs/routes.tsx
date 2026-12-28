import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';

import { PATH } from '@/constants/path';
import GameLayout from '@/layouts/Game';
import MainLayout from '@/layouts/Main';
import StageLayout from '@/layouts/Stage';

const Auth = lazy(() => import('@/pages/auth'));
const Lobby = lazy(() => import('@/pages/lobby'));
const Shop = lazy(() => import('@/pages/shop'));
const Room = lazy(() => import('@/pages/room'));
const Match = lazy(() => import('@/pages/match'));
const MapViewer = lazy(() => import('@/pages/map-viewer'));
const NotFound = lazy(() => import('@/pages/not-found'));

export const router = createBrowserRouter([
  {
    element: <StageLayout />,
    children: [
      { path: PATH.HOMEPAGE, element: <Navigate replace to={PATH.LOBBY} /> },
      { path: PATH.LOGIN, element: <Auth /> },
      {
        element: <GameLayout />,
        children: [
          { path: PATH.LOBBY, element: <Lobby /> },
          { path: PATH.SHOP, element: <Shop /> },
          { path: PATH.ROOM, element: <Room /> },
          { path: PATH.MATCH, element: <Match /> },
        ],
      },
    ],
  },
  {
    element: <MainLayout />,
    children: [
      { path: PATH.MAPS, element: <MapViewer /> },
      { path: PATH.MAP, element: <MapViewer /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

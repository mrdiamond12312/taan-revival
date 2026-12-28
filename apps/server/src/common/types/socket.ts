import type { TClientMessages, TServerMessages } from '@taan/game';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';

import type { TPlayer } from '@/modules/user/domains/dtos/response/user.dto';

export type TServer = Server<TClientMessages, TServerMessages, DefaultEventsMap, { user: TPlayer }>;
export type TSocket = Socket<TClientMessages, TServerMessages, DefaultEventsMap, { user: TPlayer }>;

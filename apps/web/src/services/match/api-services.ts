import type { TMatchAction } from '@taan/game';

import { readReply, socket } from '@/services/socket';

/** Only stops the clock: the shot goes on even if the server does not answer. */
export const sendCharge = (isCharging: boolean) => {
  readReply(socket.emitWithAck('match:charge', isCharging)).catch(() => undefined);
};

/** Only for the others to see: one that is lost does no harm. */
export const sendProgress = (percent: number) => {
  readReply(socket.emitWithAck('match:progress', percent)).catch(() => undefined);
};

/** The server does not wait for ever, should this one be lost. */
export const sendLoaded = () => {
  readReply(socket.emitWithAck('match:loaded')).catch(() => undefined);
};

export const pickCard = (card: number) => readReply(socket.emitWithAck('match:card', card));

export const sendAction = (action: TMatchAction) =>
  readReply(socket.emitWithAck('match:action', action));

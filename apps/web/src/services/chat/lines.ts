import type { TChatMessage } from '@taan/game';

/** `id` counts them up. */
export type TChatLine = TChatMessage & { id: number };

/** Below the key of the session, so that logging out forgets the chat too. */
export const CHAT_KEY = ['session', 'chat'];
export const WHISPER_KEY = ['session', 'whisper'];
const MAX_LINES = 200;

/** `to` stays while `isOn` is false, to go on with later. */
export type TWhisper = { isOn: boolean; to: string | undefined; startedAt: number };

/** Whispers and the guild reach a player anywhere. */
export const isHeardIn = (line: TChatMessage, roomId: string | null): boolean =>
  line.to !== undefined || line.isGuild === true || line.roomId === roomId;

/** The other one of a whisper. */
export const getPartner = ({ name, to }: TChatMessage, myName: string): string | undefined =>
  name === myName ? to : name;

export const addChatLine = (lines: TChatLine[] = [], message: TChatMessage): TChatLine[] => [
  ...lines.slice(1 - MAX_LINES),
  { ...message, id: (lines.at(-1)?.id ?? 0) + 1 },
];

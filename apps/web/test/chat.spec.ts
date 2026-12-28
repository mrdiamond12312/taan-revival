import { expect, it } from 'vitest';

import { addChatLine, getPartner, isHeardIn, type TChatLine } from '@/services/chat/lines';

it('keeps the newest lines of the chat, each with its own number', () => {
  let lines: TChatLine[] | undefined;
  for (let index = 1; index <= 205; index++) {
    lines = addChatLine(lines, { roomId: null, name: 'a', text: String(index) });
  }
  expect(lines).toHaveLength(200);
  expect(lines?.[0]).toMatchObject({ id: 6, text: '6' });
  expect(lines?.at(-1)).toMatchObject({ id: 205, text: '205' });
});

it('shows whispers everywhere, and to whom they answer', () => {
  const said = { roomId: 'one', name: 'a', text: '' };
  expect([isHeardIn(said, 'one'), isHeardIn(said, null)]).toEqual([true, false]);
  const whisper = { roomId: null, name: 'a', to: 'b', text: '' };
  expect([isHeardIn(whisper, 'one'), isHeardIn(whisper, null)]).toEqual([true, true]);
  const toGuild = { ...said, roomId: null, isGuild: true };
  expect([isHeardIn(toGuild, 'one'), isHeardIn(toGuild, null)]).toEqual([true, true]);
  expect([getPartner(whisper, 'a'), getPartner(whisper, 'b')]).toEqual(['b', 'a']);
});

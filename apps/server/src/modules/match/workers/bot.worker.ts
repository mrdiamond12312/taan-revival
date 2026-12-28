import { setPriority } from 'node:os';
import { parentPort } from 'node:worker_threads';

import { thinkInTime } from '@/modules/match/helpers/think-in-time';
import type { TBotAnswer, TBotQuestion } from '@/modules/match/services/bot-brain.service';

// On Linux it is this thread's alone: where cores are few, the matches go before the bots.
if (process.platform === 'linux') setPriority(10);

/** Thinks for the bots of every room, so that the server can go on in the meantime. */
parentPort?.on('message', ({ id, ...question }: TBotQuestion) => {
  let answer: TBotAnswer;
  try {
    answer = { id, actions: thinkInTime(question) };
  } catch (error) {
    answer = { id, problem: String(error) };
  }
  parentPort?.postMessage(answer);
});

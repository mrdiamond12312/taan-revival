import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';

import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { TBotLevel, TBotShot, TBotTrait, TMatchAction, TMatchState, TTerrain } from '@taan/game';

import { thinkInTime } from '@/modules/match/helpers/think-in-time';

export type TBot = { level: TBotLevel; trait?: TBotTrait; lastShot?: TBotShot };
export type TBotQuestion = {
  id: number;
  state: TMatchState;
  terrain: TTerrain;
  bot: TBot;
  /** When it has to have made up its mind, as `Date.now` counts. */
  deadline: number;
};
export type TBotAnswer = { id: number; actions?: TMatchAction[]; problem?: string };

type TWaiting = { resolve: (actions: TMatchAction[]) => void; reject: (error: Error) => void };

const WORKER_FILE = join(__dirname, '../workers/bot.worker.js');

/** Lets bots think in a thread of their own: a good one may need a second, and every room would wait. */
@Injectable()
export class BotBrainService implements OnModuleDestroy {
  private worker?: Worker;
  private lastId = 0;
  private readonly waiting = new Map<number, TWaiting>();

  async onModuleDestroy(): Promise<void> {
    await this.worker?.terminate();
  }

  /** Its whole turn. */
  async choose(
    state: TMatchState,
    terrain: TTerrain,
    bot: TBot,
    deadline: number,
  ): Promise<TMatchAction[]> {
    // Tests run the sources, which a thread cannot load.
    if (!existsSync(WORKER_FILE)) return thinkInTime({ state, terrain, bot, deadline });
    this.worker ??= this.createWorker();
    const id = ++this.lastId;
    const question: TBotQuestion = { id, state, terrain, bot, deadline };
    this.worker.postMessage(question);
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
    });
  }

  private createWorker(): Worker {
    const worker = new Worker(WORKER_FILE);
    worker.on('message', ({ id, actions, problem }: TBotAnswer) => {
      const waiting = this.waiting.get(id);
      this.waiting.delete(id);
      if (actions) waiting?.resolve(actions);
      else waiting?.reject(new Error(problem));
    });
    let reason = new Error('The thread of the bots stopped');
    worker.on('error', (error) => {
      reason = error;
    });
    // The next question starts a new one.
    worker.on('exit', () => {
      this.worker = undefined;
      for (const { reject } of this.waiting.values()) reject(reason);
      this.waiting.clear();
    });
    return worker;
  }
}

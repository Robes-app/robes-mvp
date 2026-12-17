import type { Db } from '../client';
import type { UserId } from '../ids';

// Her clicks on email links, through the signed redirect (the token is the proof of whose).
export function emailClicksRepo(db: Db) {
  return {
    async record(userId: UserId, click: { kind: string; link: string }): Promise<void> {
      await db
        .insertInto('emailClicks')
        .values({ userId, kind: click.kind, link: click.link })
        .execute();
    },
  };
}

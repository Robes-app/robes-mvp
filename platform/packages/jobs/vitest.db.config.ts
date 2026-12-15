import { defineConfig } from 'vitest/config';

// One file at a time, as packages/db: the notify tick reads every user in the shared database,
// so a file creating and deleting its users alongside it raced the tick's claims (an FK error on
// app.notifications for a user another file had just deleted).
export default defineConfig({
  test: { include: ['test/**/*.db.test.ts'], fileParallelism: false },
});

/**
 * Transaction context integration via AsyncLocalStorage.
 * Current transactional client available to repositories without threading args.
 * Runtime-neutral-ish (Node + Bun `node:async_hooks`).
 */

import { AsyncLocalStorage } from "node:async_hooks";

export interface TransactionStore {
  readonly connection: string;
  readonly client: unknown;
}

const storage = new AsyncLocalStorage<TransactionStore>();

/** Run `fn` inside a transaction context. */
export function runInTransactionContext<T>(
  store: TransactionStore,
  fn: () => Promise<T>,
): Promise<T> {
  return storage.run(store, fn);
}

/** Current transaction (undefined outside transaction). */
export function currentTransaction(): TransactionStore | undefined {
  return storage.getStore();
}

/** Current transactional client or `undefined`. */
export function currentTransactionClient<TClient = unknown>(): TClient | undefined {
  return storage.getStore()?.client as TClient | undefined;
}

/** Native transaction + automatic context propagation. */
export async function withTransactionContext<T, TClient>(
  connection: string,
  fn: (client: TClient) => Promise<T>,
  runTransaction: (inner: (client: TClient) => Promise<T>) => Promise<T>,
): Promise<T> {
  return runTransaction(async (client) =>
    runInTransactionContext({ connection, client }, () => fn(client)),
  );
}

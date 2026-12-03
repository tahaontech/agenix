/**
 * @agenix/events — event publishing + subscription. In-process; no reinvented infra. Transport-agnostic.
 * No hidden global mutable state.
 */

export type EventHandler<T = unknown> = (event: T) => void | Promise<void>;

export interface EventDefinition<T = unknown> {
  readonly name: string;
  readonly _phantom?: T;
}

export class EventBus {
  readonly #handlers = new Map<string, Set<EventHandler>>();

  /** Subscribe. */
  on<T>(name: string, handler: EventHandler<T>): () => void {
    const set = this.#handlers.get(name) ?? new Set<EventHandler>();
    set.add(handler as EventHandler);
    this.#handlers.set(name, set);
    return () => {
      set.delete(handler as EventHandler);
    };
  }

  once<T>(name: string, handler: EventHandler<T>): void {
    const off = this.on<T>(name, async (event) => {
      off();
      await handler(event);
    });
  }

  /** Publish. */
  async publish<T>(name: string, event: T): Promise<void> {
    const handlers = [...(this.#handlers.get(name) ?? [])];
    await Promise.all(
      handlers.map(async (h) => {
        await h(event);
      }),
    );
  }

  /** Alias. */
  emit<T>(name: string, event: T): Promise<void> {
    return this.publish(name, event);
  }

  clear(name?: string): void {
    if (name) this.#handlers.delete(name);
    else this.#handlers.clear();
  }
}

export function defineEvent<T>(name: string): EventDefinition<T> {
  return { name };
}

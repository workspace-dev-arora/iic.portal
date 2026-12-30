import { DomainEvent } from './types';

export type DomainEventHandler = (event: DomainEvent) => void | Promise<void>;

export class DomainEventBus {
  private readonly handlers = new Map<DomainEvent['type'] | '*', Set<DomainEventHandler>>();

  subscribe(type: DomainEvent['type'] | '*', handler: DomainEventHandler): () => void {
    const bucket = this.handlers.get(type) ?? new Set<DomainEventHandler>();
    bucket.add(handler);
    this.handlers.set(type, bucket);
    return () => {
      bucket.delete(handler);
    };
  }

  async publish(event: DomainEvent): Promise<void> {
    const direct = Array.from(this.handlers.get(event.type) ?? []);
    const wildcard = Array.from(this.handlers.get('*') ?? []);
    for (const handler of [...direct, ...wildcard]) {
      await handler(event);
    }
  }
}

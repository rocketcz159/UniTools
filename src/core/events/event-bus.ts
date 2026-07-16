/**
 * A minimal typed publish/subscribe bus used for cross-cutting app events
 * (e.g. "files dropped", "job finished") without coupling emitters to listeners.
 */
export type EventMap = {
  "files:dropped": { paths: string[] };
  "job:created": { jobId: string };
  "job:finished": { jobId: string };
  "navigate": { route: string };
};

type Handler<K extends keyof EventMap> = (payload: EventMap[K]) => void;

class EventBus {
  private readonly handlers = new Map<keyof EventMap, Set<Handler<never>>>();

  on<K extends keyof EventMap>(event: K, handler: Handler<K>): () => void {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler as Handler<never>);
    this.handlers.set(event, set);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    this.handlers.get(event)?.forEach((handler) => {
      (handler as Handler<K>)(payload);
    });
  }
}

export const eventBus = new EventBus();

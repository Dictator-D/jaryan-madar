import type { Response } from 'express';
import type { SSEEventPayload } from '@jaryan-madar/shared';

type Listener = (event: SSEEventPayload) => void;

class ExecutionEventBus {
  private clients = new Map<string, Set<Response>>();
  private listeners = new Map<string, Set<Listener>>();

  subscribeSSE(executionId: string, res: Response): () => void {
    let set = this.clients.get(executionId);
    if (!set) {
      set = new Set();
      this.clients.set(executionId, set);
    }
    set.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 15000);

    return () => {
      clearInterval(heartbeat);
      const current = this.clients.get(executionId);
      if (current) {
        current.delete(res);
        if (current.size === 0) {
          this.clients.delete(executionId);
        }
      }
    };
  }

  onEvent(executionId: string, fn: Listener): () => void {
    let set = this.listeners.get(executionId);
    if (!set) {
      set = new Set();
      this.listeners.set(executionId, set);
    }
    set.add(fn);
    return () => {
      const current = this.listeners.get(executionId);
      if (current) {
        current.delete(fn);
        if (current.size === 0) this.listeners.delete(executionId);
      }
    };
  }

  emit(event: SSEEventPayload): void {
    const serialized = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    const sseSet = this.clients.get(event.executionId);
    if (sseSet) {
      for (const res of sseSet) {
        try {
          res.write(serialized);
        } catch {
          sseSet.delete(res);
        }
      }
    }
    const listenerSet = this.listeners.get(event.executionId);
    if (listenerSet) {
      for (const fn of listenerSet) {
        try {
          fn(event);
        } catch {
          // isolate subscriber errors
        }
      }
    }
  }
}

export const eventBus = new ExecutionEventBus();

import { useQueueStore } from "@/store/queue-store";
import { useHistoryStore } from "@/store/history-store";
import { useNotificationsStore } from "@/store/notifications-store";
import type { Progress } from "@/types";

export interface RunJobOptions<T> {
  toolId: string;
  title: string;
  input?: unknown;
  inputPaths?: string[];
  /** The actual work. Receives a progress reporter and an abort signal. */
  work: (ctx: {
    onProgress: (p: Progress) => void;
    signal: AbortSignal;
  }) => Promise<{ output?: T; outputPaths?: string[] }>;
}

/**
 * Runs a unit of work as a tracked job: it appears in the queue with live
 * progress, can be cancelled, records a history entry, and raises a
 * notification on completion. Every tool operation should go through this so
 * the UX (progress, cancel, history, notifications) is uniform.
 */
export async function runJob<T>(options: RunJobOptions<T>): Promise<void> {
  const queue = useQueueStore.getState();
  const history = useHistoryStore.getState();
  const notifications = useNotificationsStore.getState();

  const job = queue.createJob({
    toolId: options.toolId,
    title: options.title,
    input: options.input,
  });

  const controller = new AbortController();
  queue.setStatus(job.id, "running");

  // Reflect external cancellation (from the queue UI) into the abort signal.
  const unsub = useQueueStore.subscribe((state) => {
    const current = state.jobs.find((j) => j.id === job.id);
    if (current?.status === "cancelled") controller.abort();
  });

  try {
    const result = await options.work({
      onProgress: (p) => queue.updateProgress(job.id, p),
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      queue.setStatus(job.id, "cancelled");
      return;
    }

    queue.setStatus(job.id, "succeeded", {
      output: result.output,
      progress: { ratio: 1 },
    });
    history.addEntry({
      id: job.id,
      toolId: options.toolId,
      title: options.title,
      status: "succeeded",
      inputPaths: options.inputPaths ?? [],
      outputPaths: result.outputPaths ?? [],
      finishedAt: Date.now(),
    });
    notifications.push({
      level: "success",
      title: "Done",
      message: options.title,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      queue.setStatus(job.id, "cancelled");
      return;
    }
    const message = error instanceof Error ? error.message : "Unknown error";
    queue.setStatus(job.id, "failed", { error: message });
    notifications.push({
      level: "error",
      title: "Operation failed",
      message: `${options.title}: ${message}`,
    });
  } finally {
    unsub();
  }
}

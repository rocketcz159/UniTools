import type { ID, Progress } from "./common";

export type JobStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

/**
 * A unit of work in the global file queue. Every tool operation becomes a job
 * so the UI can show progress, allow cancellation and run tasks concurrently.
 */
export interface Job<TInput = unknown, TOutput = unknown> {
  id: ID;
  toolId: string;
  title: string;
  status: JobStatus;
  progress: Progress;
  input: TInput;
  output?: TOutput;
  error?: string;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
}

/** Result of a completed operation, persisted into history. */
export interface HistoryEntry {
  id: ID;
  toolId: string;
  title: string;
  status: Extract<JobStatus, "succeeded" | "failed" | "cancelled">;
  /** Absolute paths of inputs, for "re-run" support. */
  inputPaths: string[];
  /** Absolute paths of produced outputs. */
  outputPaths: string[];
  finishedAt: number;
}

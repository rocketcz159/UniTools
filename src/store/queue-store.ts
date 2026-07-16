import { create } from "zustand";
import type { Job, JobStatus, Progress } from "@/types";

let jobCounter = 0;
const nextJobId = () =>
  `job_${Date.now().toString(36)}_${(jobCounter++).toString(36)}`;

interface QueueState {
  jobs: Job[];
  createJob: (input: {
    toolId: string;
    title: string;
    input?: unknown;
  }) => Job;
  updateProgress: (id: string, progress: Progress) => void;
  setStatus: (id: string, status: JobStatus, patch?: Partial<Job>) => void;
  cancel: (id: string) => void;
  clearFinished: () => void;
  activeCount: () => number;
}

export const useQueueStore = create<QueueState>((set, get) => ({
  jobs: [],
  createJob: ({ toolId, title, input }) => {
    const job: Job = {
      id: nextJobId(),
      toolId,
      title,
      status: "queued",
      progress: { ratio: 0 },
      input,
      createdAt: Date.now(),
    };
    set((s) => ({ jobs: [job, ...s.jobs] }));
    return job;
  },
  updateProgress: (id, progress) =>
    set((s) => ({
      jobs: s.jobs.map((j) => (j.id === id ? { ...j, progress } : j)),
    })),
  setStatus: (id, status, patch) =>
    set((s) => ({
      jobs: s.jobs.map((j) =>
        j.id === id
          ? {
              ...j,
              status,
              ...patch,
              startedAt:
                status === "running" ? (j.startedAt ?? Date.now()) : j.startedAt,
              finishedAt:
                status === "succeeded" ||
                status === "failed" ||
                status === "cancelled"
                  ? Date.now()
                  : j.finishedAt,
            }
          : j,
      ),
    })),
  cancel: (id) =>
    set((s) => ({
      jobs: s.jobs.map((j) =>
        j.id === id && (j.status === "queued" || j.status === "running")
          ? { ...j, status: "cancelled", finishedAt: Date.now() }
          : j,
      ),
    })),
  clearFinished: () =>
    set((s) => ({
      jobs: s.jobs.filter(
        (j) => j.status === "queued" || j.status === "running",
      ),
    })),
  activeCount: () =>
    get().jobs.filter((j) => j.status === "queued" || j.status === "running")
      .length,
}));

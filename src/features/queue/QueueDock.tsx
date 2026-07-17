import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  XCircle,
  Ban,
  ChevronDown,
  Loader2,
  ListChecks,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useQueueStore } from "@/store/queue-store";
import { useI18n } from "@/hooks/use-i18n";
import type { Job } from "@/types";

const STATUS_ICON = {
  queued: <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />,
  running: <Loader2 className="h-4 w-4 animate-spin text-primary" />,
  succeeded: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
  failed: <XCircle className="h-4 w-4 text-destructive" />,
  cancelled: <Ban className="h-4 w-4 text-muted-foreground" />,
} as const;

export function QueueDock() {
  const jobs = useQueueStore((s) => s.jobs);
  const cancel = useQueueStore((s) => s.cancel);
  const clearFinished = useQueueStore((s) => s.clearFinished);
  const [collapsed, setCollapsed] = useState(false);
  const { t } = useI18n();

  const active = jobs.filter(
    (j) => j.status === "queued" || j.status === "running",
  ).length;

  return (
    <AnimatePresence>
      {jobs.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="fixed bottom-4 right-4 z-40 w-80 overflow-hidden rounded-xl border bg-card shadow-xl"
        >
          <div className="flex items-center gap-2 border-b px-3 py-2">
            <ListChecks className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">
              {t("queue.title")}{" "}
              {active > 0 && `· ${t("queue.active", { count: active })}`}
            </span>
            <div className="ml-auto flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={clearFinished}
              >
                {t("queue.clearDone")}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setCollapsed((c) => !c)}
              >
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform",
                    collapsed && "rotate-180",
                  )}
                />
              </Button>
            </div>
          </div>

          {!collapsed && (
            <div className="max-h-72 space-y-2 overflow-y-auto p-3">
              {jobs.map((job) => (
                <QueueRow key={job.id} job={job} onCancel={() => cancel(job.id)} />
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function QueueRow({ job, onCancel }: { job: Job; onCancel: () => void }) {
  const { t } = useI18n();
  const running = job.status === "running" || job.status === "queued";
  const ratio = job.progress.ratio;
  return (
    <div className="rounded-lg border bg-background p-2.5">
      <div className="flex items-center gap-2">
        {STATUS_ICON[job.status]}
        <span className="flex-1 truncate text-sm">{job.title}</span>
        {running && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs text-muted-foreground"
            onClick={onCancel}
          >
            {t("common.cancel")}
          </Button>
        )}
      </div>
      {running && (
        <Progress
          value={ratio == null ? null : Math.round(ratio * 100)}
          className="mt-2"
        />
      )}
      {job.status === "failed" && job.error && (
        <p className="mt-1 text-xs text-destructive">{job.error}</p>
      )}
    </div>
  );
}

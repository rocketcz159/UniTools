import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";
import { isTauriRuntime } from "@/services/platform";
import {
  checkForUpdate,
  installUpdate,
  takePendingStartupUpdate,
  type UpdateInfo,
} from "@/services/update/update-service";

type Status = "idle" | "checking" | "upToDate" | "available" | "installing";

/**
 * Self-update panel: shows the running version and lets the user check for,
 * download and install a newer signed release. All native work is delegated to
 * the update service (Rust). In the web preview it renders a hint instead.
 */
export function UpdateCard({ currentVersion }: { currentVersion: string }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status>("idle");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const desktop = isTauriRuntime();

  const check = useCallback(async () => {
    setStatus("checking");
    try {
      const found = await checkForUpdate();
      if (found) {
        setUpdate(found);
        setStatus("available");
      } else {
        setUpdate(null);
        setStatus("upToDate");
      }
    } catch (error) {
      setStatus("idle");
      toast.error(t("update.failed"), {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }, [t]);

  const install = useCallback(async () => {
    setStatus("installing");
    setProgress(null);
    try {
      await installUpdate({ onProgress: (ratio) => setProgress(ratio * 100) });
      // On success the app relaunches, so this rarely runs.
    } catch (error) {
      setStatus("available");
      setProgress(null);
      toast.error(t("update.installFailed"), {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  }, [t]);

  // Reflect a background auto-check performed at startup, if any.
  useEffect(() => {
    if (status !== "idle") return;
    const startupUpdate = takePendingStartupUpdate();
    if (startupUpdate) {
      setUpdate(startupUpdate);
      setStatus("available");
    }
  }, [status]);

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold">{t("update.title")}</h3>
            <p className="text-xs text-muted-foreground">
              {t("update.currentVersion")}: v{currentVersion}
            </p>
          </div>
          {desktop ? (
            <Button
              variant="outline"
              size="sm"
              onClick={check}
              disabled={status === "checking" || status === "installing"}
            >
              <RefreshCw
                className={status === "checking" ? "animate-spin" : undefined}
              />
              {status === "checking" ? t("update.checking") : t("update.check")}
            </Button>
          ) : (
            <Badge variant="secondary">{t("update.desktopOnly")}</Badge>
          )}
        </div>

        {status === "upToDate" && (
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            {t("update.upToDate")}
          </p>
        )}

        {update && (status === "available" || status === "installing") && (
          <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
            <p className="text-sm font-medium">
              {t("update.available", { version: update.version })}
            </p>
            {update.notes && (
              <div>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">
                  {t("update.notesTitle")}
                </p>
                <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                  {update.notes}
                </p>
              </div>
            )}
            {status === "installing" ? (
              <div className="space-y-1.5">
                <Progress value={progress} />
                <p className="text-xs text-muted-foreground">
                  {t("update.installing")}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Button size="sm" onClick={install}>
                  <Download />
                  {t("update.install")}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {t("update.restartNote")}
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

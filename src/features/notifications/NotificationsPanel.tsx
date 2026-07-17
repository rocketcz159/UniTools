import { useEffect } from "react";
import {
  Info,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  BellOff,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState } from "@/components/common/EmptyState";
import { useUIStore } from "@/store/ui-store";
import {
  useNotificationsStore,
  type NotificationLevel,
} from "@/store/notifications-store";
import { useI18n } from "@/hooks/use-i18n";

const ICON: Record<NotificationLevel, React.ReactNode> = {
  info: <Info className="h-4 w-4 text-primary" />,
  success: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
  warning: <AlertTriangle className="h-4 w-4 text-amber-500" />,
  error: <XCircle className="h-4 w-4 text-destructive" />,
};

export function NotificationsPanel() {
  const open = useUIStore((s) => s.notificationsOpen);
  const setOpen = useUIStore((s) => s.setNotificationsOpen);
  const items = useNotificationsStore((s) => s.items);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);
  const clear = useNotificationsStore((s) => s.clear);
  const { t } = useI18n();

  useEffect(() => {
    if (open) markAllRead();
  }, [open, markAllRead]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("notifications.title")}</DialogTitle>
        </DialogHeader>

        {items.length === 0 ? (
          <EmptyState
            icon={<BellOff className="h-5 w-5" />}
            title={t("notifications.emptyTitle")}
            description={t("notifications.emptyDesc")}
          />
        ) : (
          <>
            <ScrollArea className="max-h-96">
              <div className="space-y-2 pr-3">
                {items.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start gap-3 rounded-lg border p-3"
                  >
                    <div className="mt-0.5">{ICON[n.level]}</div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{n.title}</p>
                      {n.message && (
                        <p className="text-xs text-muted-foreground">
                          {n.message}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {new Date(n.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={clear}>
                {t("common.clearAll")}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { useNavigate } from "react-router-dom";
import { FileIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useFilesStore } from "@/store/files-store";
import { suggestToolsForFiles } from "@/services/tools/suggestions";
import { fileService } from "@/services/file/file-service";
import { useI18n } from "@/hooks/use-i18n";

/**
 * Appears after files are dropped anywhere in the app. It classifies the files
 * and offers the most relevant tools — the "drop → pick action → done" flow.
 */
export function ActionSheet() {
  const navigate = useNavigate();
  const open = useFilesStore((s) => s.actionSheetOpen);
  const setOpen = useFilesStore((s) => s.setActionSheetOpen);
  const staged = useFilesStore((s) => s.staged);
  const clear = useFilesStore((s) => s.clear);
  const { t, tool: localizeTool } = useI18n();

  const suggestions = suggestToolsForFiles(staged).slice(0, 6);

  const choose = (route: string) => {
    setOpen(false);
    navigate(route);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(o) : clear())}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("actionSheet.title")}</DialogTitle>
          <DialogDescription>
            {t("actionSheet.ready", { count: staged.length })}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-28">
          <div className="space-y-1 pr-3">
            {staged.map((f) => (
              <div
                key={f.id}
                className="flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1.5 text-sm"
              >
                <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate">{f.name}</span>
                <span className="text-xs text-muted-foreground">
                  {fileService.formatSize(f.size)}
                </span>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="grid grid-cols-2 gap-2">
          {suggestions.map((tool) => (
            <button
              key={tool.id}
              onClick={() => choose(tool.route)}
              className="group flex items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <tool.icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {localizeTool(tool).title}
                </p>
                {tool.status !== "available" && (
                  <Badge variant="secondary" className="mt-0.5 text-[10px]">
                    {t(tool.status === "beta" ? "toolCard.beta" : "toolCard.soon")}
                  </Badge>
                )}
              </div>
            </button>
          ))}
          {suggestions.length === 0 && (
            <p className="col-span-2 py-4 text-center text-sm text-muted-foreground">
              {t("actionSheet.noMatch")}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

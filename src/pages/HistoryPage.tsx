import { useNavigate } from "react-router-dom";
import { RotateCcw, Trash2, History as HistoryIcon } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/common/EmptyState";
import { useHistoryStore } from "@/store/history-store";
import { pluginRegistry } from "@/core/plugins/registry";

export default function HistoryPage() {
  const navigate = useNavigate();
  const entries = useHistoryStore((s) => s.entries);
  const remove = useHistoryStore((s) => s.remove);
  const clear = useHistoryStore((s) => s.clear);

  return (
    <div className="space-y-6">
      <PageHeader
        title="History"
        description="Review and re-run past operations."
        actions={
          entries.length > 0 ? (
            <Button variant="outline" size="sm" onClick={clear}>
              Clear all
            </Button>
          ) : undefined
        }
      />

      {entries.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-5 w-5" />}
          title="No history yet"
          description="Operations you run will appear here so you can repeat them."
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {entries.map((e) => {
              const tool = pluginRegistry.getTool(e.toolId);
              return (
                <div
                  key={e.id}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(e.finishedAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge
                    variant={e.status === "succeeded" ? "success" : "destructive"}
                  >
                    {e.status}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={!tool}
                    onClick={() => tool && navigate(tool.route)}
                    aria-label="Re-run"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive"
                    onClick={() => remove(e.id)}
                    aria-label="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

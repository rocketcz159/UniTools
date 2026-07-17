import { Hammer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";
import type { ToolDescriptor } from "@/types";

/**
 * Consistent scaffold shown for tools that are designed but not yet
 * implemented. It documents the intended workflow so the roadmap is visible
 * inside the product itself.
 */
export function ComingSoon({ tool }: { tool: ToolDescriptor }) {
  const { t, tool: localizeTool } = useI18n();
  const { title } = localizeTool(tool);
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Hammer className="h-6 w-6" />
        </div>
        <Badge variant="secondary">{t("comingSoon.badge")}</Badge>
        <h3 className="text-lg font-medium">{t("comingSoon.title", { name: title })}</h3>
        <p className="max-w-md text-sm text-muted-foreground">
          {t("comingSoon.body", { name: title })}
        </p>
      </CardContent>
    </Card>
  );
}

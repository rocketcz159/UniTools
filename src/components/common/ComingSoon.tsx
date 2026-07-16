import { Hammer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { ToolDescriptor } from "@/types";

/**
 * Consistent scaffold shown for tools that are designed but not yet
 * implemented. It documents the intended workflow so the roadmap is visible
 * inside the product itself.
 */
export function ComingSoon({ tool }: { tool: ToolDescriptor }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Hammer className="h-6 w-6" />
        </div>
        <Badge variant="secondary">On the roadmap</Badge>
        <h3 className="text-lg font-medium">{tool.title} is coming soon</h3>
        <p className="max-w-md text-sm text-muted-foreground">
          The interface and pipeline for “{tool.title}” are designed and wired
          into the plugin system. The processing engine will be enabled in an
          upcoming phase — no UI changes required when it lands.
        </p>
      </CardContent>
    </Card>
  );
}

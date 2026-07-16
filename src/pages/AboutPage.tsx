import { Boxes, Github, Heart } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { pluginRegistry } from "@/core/plugins/registry";

export default function AboutPage() {
  const plugins = pluginRegistry.getPlugins();
  const toolCount = pluginRegistry.getTools().length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="About UniTools" />

      <Card>
        <CardContent className="flex items-center gap-4 p-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow">
            <Boxes className="h-8 w-8" />
          </div>
          <div>
            <h2 className="text-xl font-semibold">UniTools</h2>
            <p className="text-sm text-muted-foreground">
              A unified, modern desktop utility suite.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="secondary">v0.1.0</Badge>
              <Badge variant="outline">Tauri + React</Badge>
              <Badge variant="outline">{toolCount} tools</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <h3 className="mb-3 text-sm font-semibold">Installed plugins</h3>
          <div className="space-y-2">
            {plugins.map((p) => (
              <div
                key={p.manifest.id}
                className="flex items-center justify-between rounded-lg border px-3 py-2"
              >
                <div>
                  <p className="text-sm font-medium">{p.manifest.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.manifest.description}
                  </p>
                </div>
                <Badge variant="outline">v{p.manifest.version}</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center justify-between p-6 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            Built with <Heart className="h-4 w-4 text-red-500" /> using open
            source
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Github className="h-4 w-4" /> unitools
          </span>
        </CardContent>
      </Card>
    </div>
  );
}

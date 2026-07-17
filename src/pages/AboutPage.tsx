import { useEffect, useState } from "react";
import { Boxes, Github, Heart } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { UpdateCard } from "@/components/common/UpdateCard";
import { pluginRegistry } from "@/core/plugins/registry";
import { useI18n } from "@/hooks/use-i18n";
import { getAppVersion } from "@/services/update/update-service";

export default function AboutPage() {
  const plugins = pluginRegistry.getPlugins();
  const toolCount = pluginRegistry.getTools().length;
  const { t } = useI18n();
  const [version, setVersion] = useState("0.1.0");

  useEffect(() => {
    void getAppVersion().then(setVersion);
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("about.title")} />

      <Card>
        <CardContent className="flex items-center gap-4 p-6">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow">
            <Boxes className="h-8 w-8" />
          </div>
          <div>
            <h2 className="text-xl font-semibold">UniTools</h2>
            <p className="text-sm text-muted-foreground">
              {t("about.tagline")}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="secondary">v{version}</Badge>
              <Badge variant="outline">Tauri + React</Badge>
              <Badge variant="outline">{t("about.toolsBadge", { count: toolCount })}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <UpdateCard currentVersion={version} />

      <Card>
        <CardContent className="p-6">
          <h3 className="mb-3 text-sm font-semibold">{t("about.installedPlugins")}</h3>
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
            {t("about.builtWith")} <Heart className="h-4 w-4 text-red-500" />{" "}
            {t("about.openSource")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Github className="h-4 w-4" /> unitools
          </span>
        </CardContent>
      </Card>
    </div>
  );
}

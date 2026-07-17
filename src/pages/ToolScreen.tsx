import { Suspense } from "react";
import { useLocation } from "react-router-dom";
import { pluginRegistry } from "@/core/plugins/registry";
import { PageHeader } from "@/components/common/PageHeader";
import { ComingSoon } from "@/components/common/ComingSoon";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";
import { useI18n } from "@/hooks/use-i18n";

/**
 * Generic host for a single tool. It looks the tool up in the registry by its
 * route, then either renders the tool's own screen (lazy-loaded) or a
 * consistent "coming soon" scaffold. Adding a tool never touches this file.
 */
export default function ToolScreen() {
  const { pathname } = useLocation();
  const { t, tool: localizeTool } = useI18n();
  const tool = pluginRegistry.getTools().find((item) => item.route === pathname);

  if (!tool) {
    return (
      <EmptyState
        title={t("toolScreen.notFoundTitle")}
        description={t("toolScreen.notFoundDesc", { path: pathname })}
      />
    );
  }

  const Icon = tool.icon;
  const { title, description } = localizeTool(tool);

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        icon={<Icon className="h-5 w-5" />}
      />
      {tool.component ? (
        <Suspense fallback={<Loader />}>
          <tool.component />
        </Suspense>
      ) : (
        <ComingSoon tool={tool} />
      )}
    </div>
  );
}

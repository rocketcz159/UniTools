import { Suspense } from "react";
import { useLocation } from "react-router-dom";
import { pluginRegistry } from "@/core/plugins/registry";
import { PageHeader } from "@/components/common/PageHeader";
import { ComingSoon } from "@/components/common/ComingSoon";
import { EmptyState } from "@/components/common/EmptyState";
import { Loader } from "@/components/common/Loader";

/**
 * Generic host for a single tool. It looks the tool up in the registry by its
 * route, then either renders the tool's own screen (lazy-loaded) or a
 * consistent "coming soon" scaffold. Adding a tool never touches this file.
 */
export default function ToolScreen() {
  const { pathname } = useLocation();
  const tool = pluginRegistry.getTools().find((t) => t.route === pathname);

  if (!tool) {
    return (
      <EmptyState
        title="Tool not found"
        description={`No tool is registered for ${pathname}.`}
      />
    );
  }

  const Icon = tool.icon;

  return (
    <div className="space-y-6">
      <PageHeader
        title={tool.title}
        description={tool.description}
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

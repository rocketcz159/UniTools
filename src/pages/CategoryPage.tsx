import { motion } from "framer-motion";
import { pluginRegistry } from "@/core/plugins/registry";
import { PageHeader } from "@/components/common/PageHeader";
import { ToolCard } from "@/components/common/ToolCard";
import { EmptyState } from "@/components/common/EmptyState";
import { CATEGORY_META } from "@/app/navigation";
import type { ToolCategory } from "@/types";

const grid = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.03 } },
};
const cell = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } };

export default function CategoryPage({ category }: { category: ToolCategory }) {
  const meta = CATEGORY_META[category];
  const tools = pluginRegistry.getToolsByCategory(category);

  return (
    <div className="space-y-6">
      <PageHeader title={meta.label} description={meta.description} />
      {tools.length === 0 ? (
        <EmptyState
          title="No tools registered"
          description="This category has no tools yet."
        />
      ) : (
        <motion.div
          variants={grid}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {tools.map((tool) => (
            <motion.div key={tool.id} variants={cell}>
              <ToolCard tool={tool} />
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}

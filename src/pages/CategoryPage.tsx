import { motion } from "framer-motion";
import { pluginRegistry } from "@/core/plugins/registry";
import { PageHeader } from "@/components/common/PageHeader";
import { ToolCard } from "@/components/common/ToolCard";
import { EmptyState } from "@/components/common/EmptyState";
import { useI18n } from "@/hooks/use-i18n";
import type { ToolCategory } from "@/types";

const grid = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.03 } },
};
const cell = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } };

export default function CategoryPage({ category }: { category: ToolCategory }) {
  const tools = pluginRegistry.getToolsByCategory(category);
  const { t } = useI18n();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(`categories.${category}.label`)}
        description={t(`categories.${category}.description`)}
      />
      {tools.length === 0 ? (
        <EmptyState
          title={t("category.noToolsTitle")}
          description={t("category.noToolsDesc")}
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

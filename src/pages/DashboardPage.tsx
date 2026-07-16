import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, ArrowRight, Clock } from "lucide-react";
import { pluginRegistry } from "@/core/plugins/registry";
import { PageHeader } from "@/components/common/PageHeader";
import { ToolCard } from "@/components/common/ToolCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dropzone } from "@/components/common/Dropzone";
import { useHistoryStore } from "@/store/history-store";
import { CATEGORY_META } from "@/app/navigation";
import type { ToolCategory } from "@/types";

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.04 } },
};
const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0 },
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const featured = pluginRegistry.getFeaturedTools();
  const entries = useHistoryStore((s) => s.entries);
  const categories = Object.keys(CATEGORY_META) as ToolCategory[];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Welcome to UniTools"
        description="One place for PDF, images, documents, translation, compression and conversion."
      />

      <Dropzone hint="Drop files anywhere — UniTools will suggest the best tools" />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Most used tools
          </h2>
        </div>
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {featured.map((tool) => (
            <motion.div key={tool.id} variants={item}>
              <ToolCard tool={tool} />
            </motion.div>
          ))}
        </motion.div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat) => {
          const meta = CATEGORY_META[cat];
          const count = pluginRegistry.getToolsByCategory(cat).length;
          return (
            <Card
              key={cat}
              className="cursor-pointer transition-colors hover:border-primary/40"
              onClick={() => navigate(`/${cat}`)}
            >
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <h3 className="font-medium">{meta.label}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {count} tools
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          );
        })}
      </section>

      {entries.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Recent activity
              </h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate("/history")}>
              View all
            </Button>
          </div>
          <Card>
            <CardContent className="divide-y p-0">
              {entries.slice(0, 5).map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <span className="truncate">{e.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(e.finishedAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}

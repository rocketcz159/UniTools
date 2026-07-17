import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";
import type { ToolDescriptor } from "@/types";

const STATUS_KEY: Record<ToolDescriptor["status"], string> = {
  available: "toolCard.ready",
  beta: "toolCard.beta",
  planned: "toolCard.soon",
};

export function ToolCard({ tool }: { tool: ToolDescriptor }) {
  const navigate = useNavigate();
  const { t, tool: localizeTool } = useI18n();
  const { title, description } = localizeTool(tool);
  const Icon = tool.icon;

  return (
    <motion.button
      type="button"
      onClick={() => navigate(tool.route)}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      className={cn(
        "group flex h-full flex-col items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-sm",
        "hover:border-primary/40 hover:shadow-md",
      )}
    >
      <div className="flex w-full items-start justify-between">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          <Icon className="h-5 w-5" />
        </div>
        <div className="flex items-center gap-1.5">
          {tool.status !== "available" && (
            <Badge
              variant={tool.status === "beta" ? "warning" : "secondary"}
              className="text-[10px]"
            >
              {t(STATUS_KEY[tool.status])}
            </Badge>
          )}
          <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
      </div>
      <div>
        <h3 className="font-medium">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </motion.button>
  );
}

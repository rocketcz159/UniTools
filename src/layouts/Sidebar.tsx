import { NavLink } from "react-router-dom";
import { motion } from "framer-motion";
import { Boxes } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_SECTIONS } from "@/app/navigation";
import { useUIStore } from "@/store/ui-store";
import { useI18n } from "@/hooks/use-i18n";
import { pluginRegistry } from "@/core/plugins/registry";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function Sidebar() {
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const { t } = useI18n();

  return (
    <motion.aside
      animate={{ width: collapsed ? 72 : 248 }}
      transition={{ type: "spring", stiffness: 400, damping: 34 }}
      className="flex h-full flex-col border-r border-sidebar-border bg-sidebar"
    >
      <div className="flex h-14 items-center gap-2.5 px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <Boxes className="h-5 w-5" />
        </div>
        {!collapsed && (
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold">UniTools</span>
            <span className="text-[11px] text-muted-foreground">
              {t("nav.tagline")}
            </span>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {NAV_SECTIONS.map((section) => (
          <div key={section.id} className="space-y-1">
            {section.id === "tools" && !collapsed && (
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {t("nav.toolsSection")}
              </p>
            )}
            {section.items.map((item) => {
              const count = item.category
                ? pluginRegistry.getToolsByCategory(item.category).length
                : 0;
              return (
                <SidebarLink
                  key={item.id}
                  to={item.route}
                  icon={<item.icon className="h-[18px] w-[18px]" />}
                  label={t(`nav.${item.id}`)}
                  badge={count > 0 ? count : undefined}
                  collapsed={collapsed}
                />
              );
            })}
          </div>
        ))}
      </nav>
    </motion.aside>
  );
}

interface SidebarLinkProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  collapsed: boolean;
}

function SidebarLink({ to, icon, label, badge, collapsed }: SidebarLinkProps) {
  const link = (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        cn(
          "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          "text-sidebar-foreground hover:bg-sidebar-accent hover:text-accent-foreground",
          isActive &&
            "bg-sidebar-accent text-accent-foreground",
          collapsed && "justify-center px-0",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="sidebar-active"
              className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary"
            />
          )}
          {icon}
          {!collapsed && <span className="flex-1 truncate">{label}</span>}
          {!collapsed && badge != null && (
            <span className="rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">
              {badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );

  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

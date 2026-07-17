import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutDashboard, Settings, Info, History } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { useUIStore } from "@/store/ui-store";
import { pluginRegistry } from "@/core/plugins/registry";
import { useI18n } from "@/hooks/use-i18n";

const QUICK_LINKS = [
  { id: "dashboard", route: "/", icon: LayoutDashboard },
  { id: "history", route: "/history", icon: History },
  { id: "settings", route: "/settings", icon: Settings },
  { id: "about", route: "/about", icon: Info },
];

export function CommandPalette() {
  const navigate = useNavigate();
  const open = useUIStore((s) => s.commandPaletteOpen);
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const toggle = useUIStore((s) => s.toggleCommandPalette);
  const { t, tool: localizeTool } = useI18n();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const go = (route: string) => {
    setOpen(false);
    navigate(route);
  };

  const tools = pluginRegistry.getTools();

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder={t("palette.search")} />
      <CommandList>
        <CommandEmpty>{t("palette.empty")}</CommandEmpty>

        <CommandGroup heading={t("palette.tools")}>
          {tools.map((tool) => {
            const { title, description } = localizeTool(tool);
            return (
              <CommandItem
                key={tool.id}
                value={`${title} ${description} ${(tool.keywords ?? []).join(" ")}`}
                onSelect={() => go(tool.route)}
              >
                <tool.icon className="text-muted-foreground" />
                <span className="flex-1">{title}</span>
                <span className="text-xs text-muted-foreground">
                  {t(`categories.${tool.category}.label`)}
                </span>
                {tool.status !== "available" && (
                  <Badge variant="secondary" className="text-[10px]">
                    {t(tool.status === "beta" ? "toolCard.beta" : "toolCard.soon")}
                  </Badge>
                )}
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandGroup heading={t("palette.goTo")}>
          {QUICK_LINKS.map((link) => (
            <CommandItem
              key={link.route}
              value={link.id === "history" ? t("history.title") : t(`nav.${link.id}`)}
              onSelect={() => go(link.route)}
            >
              <link.icon className="text-muted-foreground" />
              <span>
                {link.id === "history" ? t("history.title") : t(`nav.${link.id}`)}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

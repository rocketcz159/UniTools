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
import { CATEGORY_META } from "@/app/navigation";
import type { ToolCategory } from "@/types";

const QUICK_LINKS = [
  { label: "Dashboard", route: "/", icon: LayoutDashboard },
  { label: "History", route: "/history", icon: History },
  { label: "Settings", route: "/settings", icon: Settings },
  { label: "About", route: "/about", icon: Info },
];

export function CommandPalette() {
  const navigate = useNavigate();
  const open = useUIStore((s) => s.commandPaletteOpen);
  const setOpen = useUIStore((s) => s.setCommandPaletteOpen);
  const toggle = useUIStore((s) => s.toggleCommandPalette);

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
      <CommandInput placeholder="Search tools, actions and pages…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>

        <CommandGroup heading="Tools">
          {tools.map((tool) => (
            <CommandItem
              key={tool.id}
              value={`${tool.title} ${tool.description} ${(tool.keywords ?? []).join(" ")}`}
              onSelect={() => go(tool.route)}
            >
              <tool.icon className="text-muted-foreground" />
              <span className="flex-1">{tool.title}</span>
              <span className="text-xs text-muted-foreground">
                {CATEGORY_META[tool.category as ToolCategory].label}
              </span>
              {tool.status !== "available" && (
                <Badge variant="secondary" className="text-[10px]">
                  {tool.status}
                </Badge>
              )}
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandGroup heading="Go to">
          {QUICK_LINKS.map((link) => (
            <CommandItem
              key={link.route}
              value={link.label}
              onSelect={() => go(link.route)}
            >
              <link.icon className="text-muted-foreground" />
              <span>{link.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

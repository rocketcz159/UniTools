import { useNavigate } from "react-router-dom";
import {
  PanelLeft,
  Search,
  FolderOpen,
  History,
  Bell,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useUIStore } from "@/store/ui-store";
import { useNotificationsStore } from "@/store/notifications-store";
import { useSettingsStore, type ThemeMode } from "@/store/settings-store";
import { useHistoryStore } from "@/store/history-store";
import { useImportFiles } from "@/hooks/use-import-files";

export function Topbar() {
  const navigate = useNavigate();
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const openPalette = useUIStore((s) => s.setCommandPaletteOpen);
  const setNotificationsOpen = useUIStore((s) => s.setNotificationsOpen);
  const unread = useNotificationsStore((s) =>
    s.items.filter((i) => !i.read).length,
  );
  const recentFiles = useHistoryStore((s) => s.recentFiles);
  const { openPicker } = useImportFiles();

  return (
    <header className="drag-region flex h-14 items-center gap-2 border-b bg-background/80 px-3 surface-acrylic">
      <Button
        variant="ghost"
        size="icon"
        className="no-drag"
        onClick={toggleSidebar}
        aria-label="Toggle sidebar"
      >
        <PanelLeft className="h-[18px] w-[18px]" />
      </Button>

      <button
        type="button"
        onClick={() => openPalette(true)}
        className="no-drag group flex h-9 w-full max-w-md items-center gap-2 rounded-lg border bg-card/60 px-3 text-sm text-muted-foreground transition-colors hover:bg-card"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1 text-left">Search tools and actions…</span>
        <kbd className="pointer-events-none hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium sm:inline-block">
          Ctrl K
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-1 no-drag">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={() => openPicker()}>
              <FolderOpen className="h-[18px] w-[18px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Open files</TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <History className="h-[18px] w-[18px]" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel>Recent files</DropdownMenuLabel>
            {recentFiles.length === 0 ? (
              <div className="px-2 py-3 text-sm text-muted-foreground">
                No recent files yet.
              </div>
            ) : (
              recentFiles.slice(0, 6).map((f) => (
                <DropdownMenuItem key={f.id} className="flex-col items-start">
                  <span className="truncate text-sm">{f.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {f.path}
                  </span>
                </DropdownMenuItem>
              ))
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/history")}>
              View all history
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell className="h-[18px] w-[18px]" />
              {unread > 0 && (
                <Badge className="absolute -right-0.5 -top-0.5 h-4 min-w-4 justify-center rounded-full p-0 text-[10px]">
                  {unread}
                </Badge>
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Notifications</TooltipContent>
        </Tooltip>

        <ThemeToggle />
      </div>
    </header>
  );
}

function ThemeToggle() {
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const options: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];
  const Active =
    theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Theme">
          <Active className="h-[18px] w-[18px]" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onClick={() => setTheme(o.value)}>
            <o.icon className="h-4 w-4" />
            <span className="flex-1">{o.label}</span>
            {theme === o.value && (
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

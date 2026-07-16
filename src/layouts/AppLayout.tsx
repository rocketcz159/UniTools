import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DropOverlay } from "@/components/common/DropOverlay";
import { CommandPalette } from "@/features/search/CommandPalette";
import { ActionSheet } from "@/features/files/ActionSheet";
import { QueueDock } from "@/features/queue/QueueDock";
import { NotificationsPanel } from "@/features/notifications/NotificationsPanel";
import { Toaster } from "@/components/ui/sonner";
import { useGlobalFileDrop } from "@/hooks/use-global-file-drop";

export function AppLayout() {
  const { isDragging } = useGlobalFileDrop();
  const location = useLocation();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <ScrollArea className="flex-1">
          <main className="mx-auto w-full max-w-7xl px-6 py-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
        </ScrollArea>
      </div>

      {/* App-wide overlays */}
      <DropOverlay visible={isDragging} />
      <CommandPalette />
      <ActionSheet />
      <NotificationsPanel />
      <QueueDock />
      <Toaster />
    </div>
  );
}

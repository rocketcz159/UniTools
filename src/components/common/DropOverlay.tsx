import { AnimatePresence, motion } from "framer-motion";
import { UploadCloud } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

export function DropOverlay({ visible }: { visible: boolean }) {
  const { t } = useI18n();
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-background/70 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.96 }}
            animate={{ scale: 1 }}
            className="flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed border-primary bg-card/80 px-16 py-12 shadow-2xl"
          >
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 1.6 }}
              className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary"
            >
              <UploadCloud className="h-8 w-8" />
            </motion.div>
            <div className="text-center">
              <p className="text-lg font-semibold">{t("dropOverlay.title")}</p>
              <p className="text-sm text-muted-foreground">
                {t("dropOverlay.subtitle")}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

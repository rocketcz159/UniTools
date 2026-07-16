import { Toaster as Sonner } from "sonner";
import { useResolvedTheme } from "@/hooks/use-theme";

/** Themed toast host. Rendered once at the app root. */
export function Toaster() {
  const theme = useResolvedTheme();
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "group rounded-xl border bg-card text-card-foreground shadow-lg",
          description: "text-muted-foreground",
        },
      }}
    />
  );
}

export { toast } from "sonner";

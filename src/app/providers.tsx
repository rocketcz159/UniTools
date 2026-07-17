import { type ReactNode, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useThemeController } from "@/hooks/use-theme";
import { useDocumentLanguage } from "@/hooks/use-i18n";

function ThemeGate({ children }: { children: ReactNode }) {
  useThemeController();
  useDocumentLanguage();
  return <>{children}</>;
}

/** Composes all app-wide context providers in one place. */
export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeGate>
          <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        </ThemeGate>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

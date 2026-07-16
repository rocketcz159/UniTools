import { useEffect, useState } from "react";
import { AppProviders } from "@/app/providers";
import { AppRoutes } from "@/app/router";
import { bootstrapApp } from "@/app/bootstrap";
import { Loader } from "@/components/common/Loader";

export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    bootstrapApp()
      .then(() => mounted && setReady(true))
      .catch((e) => {
        console.error("Bootstrap failed", e);
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <AppProviders>
      {ready ? <AppRoutes /> : <Loader className="h-screen" />}
    </AppProviders>
  );
}

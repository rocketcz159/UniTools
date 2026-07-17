import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { AppLayout } from "@/layouts/AppLayout";
import CategoryPage from "@/pages/CategoryPage";
import ToolScreen from "@/pages/ToolScreen";
import { Loader } from "@/components/common/Loader";
import type { ToolCategory } from "@/types";

const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const AboutPage = lazy(() => import("@/pages/AboutPage"));
const HistoryPage = lazy(() => import("@/pages/HistoryPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));

const CATEGORIES: ToolCategory[] = [
  "pdf",
  "images",
  "documents",
  "translation",
  "compression",
  "conversion",
  "ai",
];

export function AppRoutes() {
  return (
    <Suspense fallback={<Loader className="h-screen" />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />

          {CATEGORIES.map((category) => (
            <Route key={category} path={category}>
              <Route index element={<CategoryPage category={category} />} />
              <Route path=":tool" element={<ToolScreen />} />
            </Route>
          ))}

          <Route path="history" element={<HistoryPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

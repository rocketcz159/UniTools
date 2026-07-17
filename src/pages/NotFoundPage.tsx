import { useNavigate } from "react-router-dom";
import { Compass } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";

export default function NotFoundPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <div className="pt-10">
      <EmptyState
        icon={<Compass className="h-5 w-5" />}
        title={t("notFound.title")}
        description={t("notFound.description")}
        action={<Button onClick={() => navigate("/")}>{t("notFound.back")}</Button>}
      />
    </div>
  );
}

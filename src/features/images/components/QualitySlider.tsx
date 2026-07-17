import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";

interface QualitySliderProps {
  value: number;
  onChange: (value: number) => void;
  label?: string;
  hint?: string;
}

/** Quality slider (1–100) used by lossy encoders such as JPEG and WebP. */
export function QualitySlider({ value, onChange, label, hint }: QualitySliderProps) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor="quality">{label ?? t("pages.image.quality")}</Label>
        <span className="text-sm tabular-nums text-muted-foreground">{value}</span>
      </div>
      <input
        id="quality"
        type="range"
        min={1}
        max={100}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-primary"
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

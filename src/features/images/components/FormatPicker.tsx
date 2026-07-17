import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";
import type { ImageFormat } from "@/services/image/image-service";

const FORMATS: { value: ImageFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "jpeg", label: "JPEG" },
  { value: "webp", label: "WebP" },
  { value: "bmp", label: "BMP" },
  { value: "tiff", label: "TIFF" },
  { value: "gif", label: "GIF" },
];

interface FormatPickerProps {
  value: ImageFormat;
  onChange: (format: ImageFormat) => void;
  label?: string;
}

/** Button-group selector for the output image format. */
export function FormatPicker({ value, onChange, label }: FormatPickerProps) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <Label>{label ?? t("pages.image.outputFormat")}</Label>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {FORMATS.map((format) => (
          <button
            key={format.value}
            type="button"
            onClick={() => onChange(format.value)}
            className={cn(
              "rounded-lg border py-2 text-sm font-medium transition-colors",
              value === format.value
                ? "border-primary bg-primary/5 text-primary"
                : "border-border hover:bg-accent",
            )}
          >
            {format.label}
          </button>
        ))}
      </div>
    </div>
  );
}

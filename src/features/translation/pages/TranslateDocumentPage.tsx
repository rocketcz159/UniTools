import { useMemo, useState } from "react";
import { ArrowRight, FileText, Languages, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { FileStager } from "@/components/common/FileStager";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import {
  translationRegistry,
  resolveTranslateConfig,
  CORE_LANGUAGES,
  type LanguageCode,
} from "@/providers/translation";
import { useSettingsStore } from "@/store/settings-store";
import { translateFile } from "@/services/translation/translation-service";
import { runJob } from "@/services/queue/run-job";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/** Input extensions the native engine can translate (mirrors Rust `classify`). */
const SUPPORTED_EXTENSIONS = [
  "txt",
  "text",
  "log",
  "md",
  "markdown",
  "html",
  "htm",
  "csv",
  "tsv",
  "json",
  "xml",
  "pdf",
  "docx",
];

/** Resolves the output extension for a given input (PDF becomes plain text). */
function outputExtensionFor(extension: string): string {
  const lower = extension.toLowerCase();
  if (lower === "pdf") return "txt";
  if (lower === "docx") return "docx";
  return lower;
}

/**
 * Whole-document translation: translates a file (PDF, Word, text, Markdown,
 * HTML, CSV, …) through the active provider while preserving its structure. The
 * text extraction, translation and file writing all happen in Rust; this screen
 * only stages the input, picks languages and chooses the destination.
 */
export default function TranslateDocumentPage() {
  const { t } = useI18n();
  const providerId = useSettingsStore((state) => state.translationProviderId);
  const provider = useMemo(
    () =>
      translationRegistry.list().find((p) => p.info.id === providerId) ??
      translationRegistry.getActive(),
    [providerId],
  );

  const [source, setSource] = useState<LanguageCode>("auto");
  const [target, setTarget] = useState<LanguageCode>("cs");
  const [file, setFile] = useState<ManagedFile | null>(null);

  const languages = useMemo(
    () =>
      CORE_LANGUAGES.map((language) =>
        language.code === "auto"
          ? { ...language, label: t("translate.detect") }
          : language,
      ),
    [t],
  );

  const selectFiles = (incoming: ManagedFile[]) => {
    const latest = incoming[incoming.length - 1];
    if (!latest) return;
    if (!SUPPORTED_EXTENSIONS.includes(latest.extension.toLowerCase())) {
      toast.error(t("translate.doc.unsupported"));
      return;
    }
    setFile(latest);
  };

  const baseName = () => {
    if (!file) return "translated";
    return file.name.replace(/\.[^.]+$/, "") || "translated";
  };

  const run = async () => {
    if (!file) return;

    const config = resolveTranslateConfig(providerId);
    if (!config.ok) {
      toast.error(t("translate.failed"), { description: config.error.message });
      return;
    }

    const outputExtension = outputExtensionFor(file.extension);
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: `${baseName()}.${target}.${outputExtension}`,
      filters: [{ name: outputExtension.toUpperCase(), extensions: [outputExtension] }],
    });
    if (!output) return;

    await runJob({
      toolId: "translate.document",
      title: t("translate.doc.jobTitle", { name: file.name }),
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const result = await translateFile({
          config: config.value,
          input: file.path,
          output,
          source,
          target,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(t("translate.doc.done", { count: result.segmentCount }), {
          description: t("translate.via", { provider: provider?.info.name ?? providerId }),
        });
        return { output: result, outputPaths: [output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex items-center gap-2">
            <Label className="text-xs text-muted-foreground">
              {t("translate.doc.from")}
            </Label>
            <LanguageSelect value={source} onChange={setSource} options={languages} />
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground" />
          <div className="flex items-center gap-2">
            <Label className="text-xs text-muted-foreground">
              {t("translate.doc.to")}
            </Label>
            <LanguageSelect
              value={target}
              onChange={setTarget}
              options={languages.filter((l) => l.code !== "auto")}
            />
          </div>
          <div className="ml-auto">
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="h-3 w-3" />
              {provider?.info.name ?? t("translate.noProvider")}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <FileStager
        files={file ? [file] : []}
        onChange={selectFiles}
        single
        hint={t("translate.doc.dropHint")}
      />

      <div className="flex items-center gap-2">
        <Button onClick={run} disabled={!file}>
          <Languages className="h-4 w-4" />
          {t("translate.doc.run")}
        </Button>
        <p className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />
          {t("translate.doc.note")}
        </p>
      </div>
    </div>
  );
}

function LanguageSelect({
  value,
  onChange,
  options,
}: {
  value: LanguageCode;
  onChange: (v: LanguageCode) => void;
  options: { code: LanguageCode; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as LanguageCode)}
      className="h-9 rounded-lg border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {options.map((o) => (
        <option key={o.code} value={o.code}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

import { useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Copy, FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { aiRegistry } from "@/providers/ai";
import { useSettingsStore } from "@/store/settings-store";
import { useI18n } from "@/hooks/use-i18n";

type SummaryLength = "short" | "medium" | "long";

const selectClass =
  "h-9 rounded-lg border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function SummarizePage() {
  const providerId = useSettingsStore((state) => state.aiProviderId);
  const { t } = useI18n();
  const provider = useMemo(
    () =>
      aiRegistry.list().find((p) => p.info.id === providerId) ??
      aiRegistry.getActive(),
    [providerId],
  );
  const LENGTHS: { value: SummaryLength; label: string }[] = [
    { value: "short", label: t("ai.summarize.short") },
    { value: "medium", label: t("ai.summarize.medium") },
    { value: "long", label: t("ai.summarize.long") },
  ];
  const LANGUAGES: { value: string; label: string }[] = [
    { value: "auto", label: t("ai.summarize.langAuto") },
    { value: "cs", label: "Čeština" },
    { value: "en", label: "English" },
  ];
  const [length, setLength] = useState<SummaryLength>("medium");
  const [language, setLanguage] = useState("auto");
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [progress, setProgress] = useState<number | null>(0);
  const abortRef = useRef<AbortController | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!provider) throw new Error("No AI provider available.");
      abortRef.current = new AbortController();
      setProgress(null);
      const result = await provider.summarize({
        text: input,
        length,
        language,
        onProgress: (p) => setProgress(p.ratio == null ? null : p.ratio * 100),
        signal: abortRef.current.signal,
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
    onSuccess: (text) => {
      setOutput(text);
      setProgress(100);
      toast.success(t("ai.summarize.ready"), {
        description: t("translate.via", { provider: provider?.info.name ?? "" }),
      });
    },
    onError: (e: Error) => {
      setProgress(0);
      toast.error(t("ai.summarize.failed"), { description: e.message });
    },
  });

  const configured = provider?.isConfigured() ?? false;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {t("ai.summarize.length")}
            </span>
            <select
              className={selectClass}
              value={length}
              onChange={(e) => setLength(e.target.value as SummaryLength)}
            >
              {LENGTHS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {t("ai.summarize.language")}
            </span>
            <select
              className={selectClass}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="h-3 w-3" />
              {provider?.info.name ?? t("ai.noProvider")}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {!configured && (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            {t("ai.notConfigured")}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 p-4">
            <label className="text-xs font-medium text-muted-foreground">
              {t("ai.summarize.source")}
            </label>
            <Textarea
              data-selectable
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("ai.summarize.sourcePlaceholder")}
              className="min-h-64 resize-none"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">
                {t("ai.summarize.result")}
              </label>
              <Button
                variant="ghost"
                size="sm"
                disabled={!output}
                onClick={() => {
                  void navigator.clipboard.writeText(output);
                  toast.success(t("common.copied"));
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                {t("common.copy")}
              </Button>
            </div>
            <Textarea
              data-selectable
              value={output}
              readOnly
              placeholder={t("ai.summarize.resultPlaceholder")}
              className="min-h-64 resize-none bg-muted/40"
            />
          </CardContent>
        </Card>
      </div>

      {mutation.isPending && <Progress value={progress} />}

      <div className="flex items-center gap-2">
        <Button
          onClick={() => mutation.mutate()}
          disabled={!input.trim() || !configured || mutation.isPending}
        >
          <FileText className="h-4 w-4" />
          {t("ai.summarize.run")}
        </Button>
        {mutation.isPending && (
          <Button variant="outline" onClick={() => abortRef.current?.abort()}>
            {t("common.cancel")}
          </Button>
        )}
        <p className="ml-auto text-xs text-muted-foreground">
          {t("ai.summarize.chunkNote")} • {t("ai.providerInSettings")}
        </p>
      </div>
    </div>
  );
}

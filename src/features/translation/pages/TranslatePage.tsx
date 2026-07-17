import { useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeftRight, Copy, Languages, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import {
  translationRegistry,
  CORE_LANGUAGES,
  type LanguageCode,
} from "@/providers/translation";
import { useSettingsStore } from "@/store/settings-store";
import { useI18n } from "@/hooks/use-i18n";

export default function TranslatePage() {
  const providerId = useSettingsStore((state) => state.translationProviderId);
  const { t } = useI18n();
  const provider = useMemo(
    () =>
      translationRegistry.list().find((p) => p.info.id === providerId) ??
      translationRegistry.getActive(),
    [providerId],
  );
  const [source, setSource] = useState<LanguageCode>("auto");
  const [target, setTarget] = useState<LanguageCode>("cs");
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [progress, setProgress] = useState<number | null>(0);
  const abortRef = useRef<AbortController | null>(null);

  const languages = useMemo(
    () =>
      CORE_LANGUAGES.map((language) =>
        language.code === "auto"
          ? { ...language, label: t("translate.detect") }
          : language,
      ),
    [t],
  );

  const mutation = useMutation({
    mutationFn: async () => {
      if (!provider) throw new Error("No translation provider available.");
      abortRef.current = new AbortController();
      setProgress(null);
      const result = await provider.translate({
        text: input,
        source,
        target,
        onProgress: (p) => setProgress(p.ratio == null ? null : p.ratio * 100),
        signal: abortRef.current.signal,
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
    onSuccess: (res) => {
      setOutput(res.text);
      setProgress(100);
      toast.success(t("translate.complete"), {
        description: t("translate.via", { provider: res.provider }),
      });
    },
    onError: (e: Error) => {
      setProgress(0);
      toast.error(t("translate.failed"), { description: e.message });
    },
  });

  const swap = () => {
    if (source === "auto") return;
    setSource(target);
    setTarget(source);
    setInput(output);
    setOutput(input);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <LanguageSelect
            value={source}
            onChange={setSource}
            options={languages}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={swap}
            disabled={source === "auto"}
            aria-label={t("translate.swap")}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </Button>
          <LanguageSelect
            value={target}
            onChange={setTarget}
            options={languages.filter((l) => l.code !== "auto")}
          />
          <div className="ml-auto flex items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="h-3 w-3" />
              {provider?.info.name ?? t("translate.noProvider")}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 p-4">
            <label className="text-xs font-medium text-muted-foreground">
              {t("translate.source")}
            </label>
            <Textarea
              data-selectable
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("translate.sourcePlaceholder")}
              className="min-h-64 resize-none"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">
                {t("translate.result")}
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
              placeholder={t("translate.resultPlaceholder")}
              className="min-h-64 resize-none bg-muted/40"
            />
          </CardContent>
        </Card>
      </div>

      {mutation.isPending && <Progress value={progress} />}

      <div className="flex items-center gap-2">
        <Button
          onClick={() => mutation.mutate()}
          disabled={!input.trim() || mutation.isPending}
        >
          <Languages className="h-4 w-4" />
          {t("translate.run")}
        </Button>
        {mutation.isPending && (
          <Button variant="outline" onClick={() => abortRef.current?.abort()}>
            {t("common.cancel")}
          </Button>
        )}
        <p className="ml-auto text-xs text-muted-foreground">
          {t("translate.note")}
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

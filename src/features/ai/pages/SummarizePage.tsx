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

type SummaryLength = "short" | "medium" | "long";

const LENGTHS: { value: SummaryLength; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
];

const LANGUAGES: { value: string; label: string }[] = [
  { value: "auto", label: "Same as source" },
  { value: "cs", label: "Čeština" },
  { value: "en", label: "English" },
];

const selectClass =
  "h-9 rounded-lg border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function SummarizePage() {
  const providerId = useSettingsStore((state) => state.aiProviderId);
  const provider = useMemo(
    () =>
      aiRegistry.list().find((p) => p.info.id === providerId) ??
      aiRegistry.getActive(),
    [providerId],
  );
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
      toast.success("Summary ready", { description: `via ${provider?.info.name}` });
    },
    onError: (e: Error) => {
      setProgress(0);
      toast.error("Summarization failed", { description: e.message });
    },
  });

  const configured = provider?.isConfigured() ?? false;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Length</span>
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
            <span className="text-xs font-medium text-muted-foreground">Language</span>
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
              {provider?.info.name ?? "No provider"}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {!configured && (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            The AI provider isn't configured yet. Add an API key (or point it at a
            local server such as Ollama) in Settings → AI &amp; translation.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 p-4">
            <label className="text-xs font-medium text-muted-foreground">Text</label>
            <Textarea
              data-selectable
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste an article, report or any long text to summarize…"
              className="min-h-64 resize-none"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Summary</label>
              <Button
                variant="ghost"
                size="sm"
                disabled={!output}
                onClick={() => {
                  void navigator.clipboard.writeText(output);
                  toast.success("Copied to clipboard");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
            <Textarea
              data-selectable
              value={output}
              readOnly
              placeholder="Summary appears here…"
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
          Summarize
        </Button>
        {mutation.isPending && (
          <Button variant="outline" onClick={() => abortRef.current?.abort()}>
            Cancel
          </Button>
        )}
        <p className="ml-auto text-xs text-muted-foreground">
          Long text is chunked automatically • provider configurable in Settings
        </p>
      </div>
    </div>
  );
}

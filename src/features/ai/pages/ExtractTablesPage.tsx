import { useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Copy, Sparkles, Table } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { aiRegistry } from "@/providers/ai";
import { useSettingsStore } from "@/store/settings-store";

export default function ExtractTablesPage() {
  const providerId = useSettingsStore((state) => state.aiProviderId);
  const provider = useMemo(
    () =>
      aiRegistry.list().find((p) => p.info.id === providerId) ??
      aiRegistry.getActive(),
    [providerId],
  );
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const configured = provider?.isConfigured() ?? false;

  const mutation = useMutation({
    mutationFn: async () => {
      if (!provider) throw new Error("No AI provider available.");
      abortRef.current = new AbortController();
      const result = await provider.extractTables({
        text: input,
        signal: abortRef.current.signal,
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
    onSuccess: (csv) => {
      setOutput(csv);
      toast.success("Tables extracted", { description: `via ${provider?.info.name}` });
    },
    onError: (e: Error) => {
      toast.error("Extraction failed", { description: e.message });
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <p className="text-sm text-muted-foreground">
            Paste text containing tabular data — the model returns clean CSV.
          </p>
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
              placeholder="Paste a report, invoice or any text with tables…"
              className="min-h-64 resize-none"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">CSV</label>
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
              placeholder="Extracted CSV appears here…"
              className="min-h-64 resize-none bg-muted/40 font-mono text-xs"
            />
          </CardContent>
        </Card>
      </div>

      {mutation.isPending && <Progress value={null} />}

      <div className="flex items-center gap-2">
        <Button
          onClick={() => mutation.mutate()}
          disabled={!input.trim() || !configured || mutation.isPending}
        >
          <Table className="h-4 w-4" />
          Extract tables
        </Button>
        {mutation.isPending && (
          <Button variant="outline" onClick={() => abortRef.current?.abort()}>
            Cancel
          </Button>
        )}
        <p className="ml-auto text-xs text-muted-foreground">
          Output is RFC 4180 CSV • provider configurable in Settings
        </p>
      </div>
    </div>
  );
}

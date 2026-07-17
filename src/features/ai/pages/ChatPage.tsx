import { useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Eraser, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { aiRegistry } from "@/providers/ai";
import type { ChatMessage } from "@/providers/ai";
import { useSettingsStore } from "@/store/settings-store";
import { useI18n } from "@/hooks/use-i18n";

export default function ChatPage() {
  const providerId = useSettingsStore((state) => state.aiProviderId);
  const { t } = useI18n();
  const provider = useMemo(
    () =>
      aiRegistry.list().find((p) => p.info.id === providerId) ??
      aiRegistry.getActive(),
    [providerId],
  );
  const [context, setContext] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const configured = provider?.isConfigured() ?? false;

  const mutation = useMutation({
    mutationFn: async (history: ChatMessage[]) => {
      if (!provider) throw new Error("No AI provider available.");
      abortRef.current = new AbortController();
      const result = await provider.chat({
        messages: history,
        context: context.trim() || undefined,
        language: "auto",
        signal: abortRef.current.signal,
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
    onSuccess: (reply) => {
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    },
    onError: (e: Error) => {
      toast.error(t("ai.chat.failed"), { description: e.message });
    },
  });

  const send = () => {
    const question = input.trim();
    if (!question || mutation.isPending) return;
    const history: ChatMessage[] = [
      ...messages,
      { role: "user", content: question },
    ];
    setMessages(history);
    setInput("");
    mutation.mutate(history);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Card className="lg:sticky lg:top-4 lg:self-start">
        <CardContent className="space-y-2 p-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">
              {t("ai.chat.context")}
            </label>
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="h-3 w-3" />
              {provider?.info.name ?? t("ai.noProvider")}
            </Badge>
          </div>
          <Textarea
            data-selectable
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder={t("ai.chat.contextPlaceholder")}
            className="min-h-[24rem] resize-none"
          />
          <p className="text-xs text-muted-foreground">
            {t("ai.chat.contextHint")}
          </p>
        </CardContent>
      </Card>

      <div className="flex min-h-[32rem] flex-col gap-4">
        {!configured && (
          <Card>
            <CardContent className="p-4 text-sm text-muted-foreground">
              {t("ai.notConfigured")}
            </CardContent>
          </Card>
        )}

        <Card className="flex-1">
          <CardContent className="flex h-full flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                {t("ai.chat.conversation")}
              </span>
              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMessages([])}
                  disabled={mutation.isPending}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  {t("common.clear")}
                </Button>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {messages.length === 0 && (
                <p className="pt-8 text-center text-sm text-muted-foreground">
                  {t("ai.chat.emptyHint")}
                </p>
              )}
              {messages.map((message, index) => (
                <MessageBubble key={index} message={message} />
              ))}
              {mutation.isPending && (
                <p className="text-sm text-muted-foreground">{t("ai.chat.thinking")}</p>
              )}
            </div>

            <div className="flex items-end gap-2">
              <Textarea
                data-selectable
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={t("ai.chat.inputPlaceholder")}
                className="max-h-40 min-h-[3rem] resize-none"
                disabled={!configured}
              />
              {mutation.isPending ? (
                <Button variant="outline" onClick={() => abortRef.current?.abort()}>
                  {t("common.stop")}
                </Button>
              ) : (
                <Button onClick={send} disabled={!input.trim() || !configured}>
                  <Send className="h-4 w-4" />
                  {t("ai.chat.send")}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={isUser ? "flex justify-end" : "flex justify-start"}>
      <div
        data-selectable
        className={
          isUser
            ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground"
            : "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm"
        }
      >
        {message.content}
      </div>
    </div>
  );
}

import { PageHeader } from "@/components/common/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  useSettingsStore,
  type ThemeMode,
  type UILanguage,
} from "@/store/settings-store";
import { translationRegistry } from "@/providers/translation";
import { aiRegistry } from "@/providers/ai";

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-medium">{title}</p>
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const selectClass =
  "h-9 rounded-lg border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function SettingsPage() {
  const s = useSettingsStore();
  const providers = translationRegistry.list();
  const aiProviders = aiRegistry.list();
  const aiEndpointIsLocal = /127\.0\.0\.1|localhost|\[::1\]/.test(s.aiEndpoint);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Configure UniTools to your liking." />

      <Card>
        <CardContent className="divide-y p-4">
          <p className="pb-2 text-sm font-semibold">Appearance</p>
          <Row title="Theme" description="Light, dark or follow the system.">
            <select
              className={selectClass}
              value={s.theme}
              onChange={(e) => s.setTheme(e.target.value as ThemeMode)}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </Row>
          <Row title="Language" description="Interface language.">
            <select
              className={selectClass}
              value={s.language}
              onChange={(e) => s.setLanguage(e.target.value as UILanguage)}
            >
              <option value="system">System</option>
              <option value="cs">Čeština</option>
              <option value="en">English</option>
            </select>
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y p-4">
          <p className="pb-2 text-sm font-semibold">Files & performance</p>
          <Row
            title="Default output folder"
            description="Where produced files are saved. Empty = ask each time."
          >
            <Input
              className="w-56"
              placeholder="C:\Users\…\UniTools"
              value={s.defaultOutputDir}
              onChange={(e) => s.setDefaultOutputDir(e.target.value)}
            />
          </Row>
          <Row
            title="Concurrent jobs"
            description="How many operations run at once."
          >
            <Input
              type="number"
              min={1}
              max={8}
              className="w-20"
              value={s.maxConcurrentJobs}
              onChange={(e) =>
                s.setMaxConcurrentJobs(Number(e.target.value) || 1)
              }
            />
          </Row>
          <Row
            title="Hardware acceleration"
            description="Use the GPU for image and PDF rendering."
          >
            <Switch
              checked={s.hardwareAcceleration}
              onCheckedChange={s.setHardwareAcceleration}
            />
          </Row>
          <Row title="Automatic updates" description="Keep UniTools up to date.">
            <Switch checked={s.autoUpdate} onCheckedChange={s.setAutoUpdate} />
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y p-4">
          <p className="pb-2 text-sm font-semibold">AI & translation</p>
          <Row
            title="Translation provider"
            description="Swap backends without changing any tool."
          >
            <select
              className={selectClass}
              value={s.translationProviderId}
              onChange={(e) => {
                s.setTranslationProvider(e.target.value);
                translationRegistry.setActive(e.target.value);
              }}
            >
              {providers.map((p) => (
                <option key={p.info.id} value={p.info.id}>
                  {p.info.name}
                </option>
              ))}
            </select>
          </Row>

          {s.translationProviderId === "mymemory" && (
            <Row
              title="Free online translation"
              description="Works instantly, no setup. Online and rate-limited — switch to Ollama (offline) or DeepL (best quality) for heavy use."
            >
              <Badge variant="secondary">No key needed</Badge>
            </Row>
          )}

          {s.translationProviderId === "ollama" && (
            <>
              <Row
                title="Ollama server"
                description="URL of your local Ollama instance."
              >
                <Input
                  className="w-56"
                  placeholder="http://127.0.0.1:11434"
                  value={s.ollamaEndpoint}
                  onChange={(e) => s.setOllamaEndpoint(e.target.value)}
                />
              </Row>
              <Row
                title="Ollama model"
                description="A pulled model, e.g. llama3.1 or qwen2.5."
              >
                <Input
                  className="w-56"
                  placeholder="llama3.1"
                  value={s.ollamaModel}
                  onChange={(e) => s.setOllamaModel(e.target.value)}
                />
              </Row>
            </>
          )}

          {s.translationProviderId === "deepl" && (
            <>
              <Row title="DeepL API key" description="Kept private — sent only from Rust.">
                <Input
                  type="password"
                  className="w-56"
                  placeholder="xxxxxxxx-xxxx-…"
                  value={s.deeplApiKey}
                  onChange={(e) => s.setDeeplApiKey(e.target.value)}
                />
              </Row>
              <Row title="DeepL plan" description="Free or Pro API endpoint.">
                <select
                  className={selectClass}
                  value={s.deeplPlan}
                  onChange={(e) =>
                    s.setDeeplPlan(e.target.value as "free" | "pro")
                  }
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                </select>
              </Row>
            </>
          )}

          {s.translationProviderId === "libretranslate" && (
            <>
              <Row
                title="LibreTranslate server"
                description="URL of your self-hosted instance."
              >
                <Input
                  className="w-56"
                  placeholder="http://127.0.0.1:5000"
                  value={s.libreEndpoint}
                  onChange={(e) => s.setLibreEndpoint(e.target.value)}
                />
              </Row>
              <Row
                title="LibreTranslate API key"
                description="Optional, if your instance requires one."
              >
                <Input
                  type="password"
                  className="w-56"
                  placeholder="optional"
                  value={s.libreApiKey}
                  onChange={(e) => s.setLibreApiKey(e.target.value)}
                />
              </Row>
            </>
          )}

          <Row
            title="AI provider"
            description="Used for summaries and document intelligence."
          >
            <select
              className={selectClass}
              value={s.aiProviderId}
              onChange={(e) => {
                s.setAiProvider(e.target.value);
                aiRegistry.setActive(e.target.value);
              }}
            >
              {aiProviders.map((p) => (
                <option key={p.info.id} value={p.info.id}>
                  {p.info.name}
                </option>
              ))}
            </select>
          </Row>
          <Row
            title="AI endpoint"
            description="OpenAI, or a local server (e.g. http://127.0.0.1:11434/v1 for Ollama)."
          >
            <Input
              className="w-56"
              placeholder="https://api.openai.com/v1"
              value={s.aiEndpoint}
              onChange={(e) => s.setAiEndpoint(e.target.value)}
            />
          </Row>
          <Row title="AI model" description="e.g. gpt-4o-mini, or a local model name.">
            <Input
              className="w-56"
              placeholder="gpt-4o-mini"
              value={s.aiModel}
              onChange={(e) => s.setAiModel(e.target.value)}
            />
          </Row>
          <Row
            title="AI API key"
            description={
              aiEndpointIsLocal
                ? "Not needed for a local server."
                : "Kept private — sent only from Rust."
            }
          >
            {aiEndpointIsLocal ? (
              <Badge variant="secondary">No key needed</Badge>
            ) : (
              <Input
                type="password"
                className="w-56"
                placeholder="sk-…"
                value={s.aiApiKey}
                onChange={(e) => s.setAiApiKey(e.target.value)}
              />
            )}
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <p className="pb-2 text-sm font-semibold">Keyboard shortcuts</p>
          <Separator className="mb-2" />
          <div className="space-y-2">
            {Object.entries(s.shortcuts).map(([id, keys]) => (
              <div key={id} className="flex items-center justify-between">
                <span className="text-sm capitalize text-muted-foreground">
                  {id.replace(/-/g, " ")}
                </span>
                <kbd className="rounded border bg-muted px-2 py-0.5 text-xs">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

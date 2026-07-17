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
import { useI18n } from "@/hooks/use-i18n";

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
  const { t } = useI18n();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("settings.title")} description={t("settings.description")} />

      <Card>
        <CardContent className="divide-y p-4">
          <p className="pb-2 text-sm font-semibold">{t("settings.appearance")}</p>
          <Row title={t("settings.theme")} description={t("settings.themeDesc")}>
            <select
              className={selectClass}
              value={s.theme}
              onChange={(e) => s.setTheme(e.target.value as ThemeMode)}
            >
              <option value="light">{t("theme.light")}</option>
              <option value="dark">{t("theme.dark")}</option>
              <option value="system">{t("theme.system")}</option>
            </select>
          </Row>
          <Row title={t("settings.language")} description={t("settings.languageDesc")}>
            <select
              className={selectClass}
              value={s.language}
              onChange={(e) => s.setLanguage(e.target.value as UILanguage)}
            >
              <option value="system">{t("settings.languageSystem")}</option>
              <option value="cs">Čeština</option>
              <option value="en">English</option>
            </select>
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y p-4">
          <p className="pb-2 text-sm font-semibold">{t("settings.filesPerf")}</p>
          <Row
            title={t("settings.outputDir")}
            description={t("settings.outputDirDesc")}
          >
            <Input
              className="w-56"
              placeholder="C:\Users\…\UniTools"
              value={s.defaultOutputDir}
              onChange={(e) => s.setDefaultOutputDir(e.target.value)}
            />
          </Row>
          <Row
            title={t("settings.concurrent")}
            description={t("settings.concurrentDesc")}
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
            title={t("settings.hwAccel")}
            description={t("settings.hwAccelDesc")}
          >
            <Switch
              checked={s.hardwareAcceleration}
              onCheckedChange={s.setHardwareAcceleration}
            />
          </Row>
          <Row title={t("settings.autoUpdate")} description={t("settings.autoUpdateDesc")}>
            <Switch checked={s.autoUpdate} onCheckedChange={s.setAutoUpdate} />
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y p-4">
          <p className="pb-2 text-sm font-semibold">{t("settings.aiTranslation")}</p>
          <Row
            title={t("settings.translationProvider")}
            description={t("settings.translationProviderDesc")}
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
              title={t("settings.freeOnline")}
              description={t("settings.freeOnlineDesc")}
            >
              <Badge variant="secondary">{t("settings.noKeyNeeded")}</Badge>
            </Row>
          )}

          {s.translationProviderId === "ollama" && (
            <>
              <Row
                title={t("settings.ollamaServer")}
                description={t("settings.ollamaServerDesc")}
              >
                <Input
                  className="w-56"
                  placeholder="http://127.0.0.1:11434"
                  value={s.ollamaEndpoint}
                  onChange={(e) => s.setOllamaEndpoint(e.target.value)}
                />
              </Row>
              <Row
                title={t("settings.ollamaModel")}
                description={t("settings.ollamaModelDesc")}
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
              <Row title={t("settings.deeplKey")} description={t("settings.deeplKeyDesc")}>
                <Input
                  type="password"
                  className="w-56"
                  placeholder="xxxxxxxx-xxxx-…"
                  value={s.deeplApiKey}
                  onChange={(e) => s.setDeeplApiKey(e.target.value)}
                />
              </Row>
              <Row title={t("settings.deeplPlan")} description={t("settings.deeplPlanDesc")}>
                <select
                  className={selectClass}
                  value={s.deeplPlan}
                  onChange={(e) =>
                    s.setDeeplPlan(e.target.value as "free" | "pro")
                  }
                >
                  <option value="free">{t("settings.planFree")}</option>
                  <option value="pro">{t("settings.planPro")}</option>
                </select>
              </Row>
            </>
          )}

          {s.translationProviderId === "libretranslate" && (
            <>
              <Row
                title={t("settings.libreServer")}
                description={t("settings.libreServerDesc")}
              >
                <Input
                  className="w-56"
                  placeholder="http://127.0.0.1:5000"
                  value={s.libreEndpoint}
                  onChange={(e) => s.setLibreEndpoint(e.target.value)}
                />
              </Row>
              <Row
                title={t("settings.libreKey")}
                description={t("settings.libreKeyDesc")}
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
            title={t("settings.aiProvider")}
            description={t("settings.aiProviderDesc")}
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
            title={t("settings.aiEndpoint")}
            description={t("settings.aiEndpointDesc")}
          >
            <Input
              className="w-56"
              placeholder="https://api.openai.com/v1"
              value={s.aiEndpoint}
              onChange={(e) => s.setAiEndpoint(e.target.value)}
            />
          </Row>
          <Row title={t("settings.aiModel")} description={t("settings.aiModelDesc")}>
            <Input
              className="w-56"
              placeholder="gpt-4o-mini"
              value={s.aiModel}
              onChange={(e) => s.setAiModel(e.target.value)}
            />
          </Row>
          <Row
            title={t("settings.aiKey")}
            description={
              aiEndpointIsLocal
                ? t("settings.aiKeyDescLocal")
                : t("settings.aiKeyDescRemote")
            }
          >
            {aiEndpointIsLocal ? (
              <Badge variant="secondary">{t("settings.noKeyNeeded")}</Badge>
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
          <p className="pb-2 text-sm font-semibold">{t("settings.shortcuts")}</p>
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

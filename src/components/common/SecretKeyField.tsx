import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { useI18n } from "@/hooks/use-i18n";
import {
  deleteSecret,
  setSecret,
  type SecretId,
} from "@/services/secrets/secrets-service";

interface SecretKeyFieldProps {
  /** Which secret this field manages. */
  id: SecretId;
  /** Whether a key is currently stored (mirrors the keychain). */
  present: boolean;
  /** Called after the stored state changes so the parent can update its flag. */
  onPresenceChange: (present: boolean) => void;
  placeholder?: string;
}

/**
 * Manages a single API key held in the OS keychain. The value is never read
 * back into the webview — the field can only save a new key or remove the
 * existing one, and shows whether one is currently stored.
 */
export function SecretKeyField({
  id,
  present,
  onPresenceChange,
  placeholder,
}: SecretKeyFieldProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const value = draft.trim();
    if (!value) return;
    setBusy(true);
    try {
      await setSecret(id, value);
      onPresenceChange(true);
      setDraft("");
      toast.success(t("settings.keySaved"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("settings.keySaveFailed"),
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteSecret(id);
      onPresenceChange(false);
      setDraft("");
      toast.success(t("settings.keyRemoved"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("settings.keyRemoveFailed"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {present && (
        <Badge variant="secondary" className="shrink-0">
          {t("settings.keySet")}
        </Badge>
      )}
      <Input
        type="password"
        className="w-44"
        placeholder={present ? "••••••••" : placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void save();
        }}
        disabled={busy}
      />
      <Button
        size="sm"
        onClick={() => void save()}
        disabled={busy || !draft.trim()}
      >
        {t("settings.save")}
      </Button>
      {present && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void remove()}
          disabled={busy}
        >
          {t("settings.remove")}
        </Button>
      )}
    </div>
  );
}

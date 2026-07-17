//! Secure secret storage backed by the operating system credential store.
//!
//! API keys (DeepL, LibreTranslate, the OpenAI-compatible AI backend) used to be
//! persisted by the frontend in `localStorage` — readable plain text. They now
//! live in the OS keychain via the [`keyring`] crate: Windows Credential
//! Manager, macOS Keychain and the Linux Secret Service. The frontend can only
//! *set*, *delete* or *check the presence* of a secret — it can never read one
//! back — and the translation / AI command layers resolve the actual value in
//! Rust at call time, so keys never travel through the webview again.

pub mod commands;

use keyring::Entry;

/// Service name the secrets are grouped under in the OS credential store.
const SERVICE: &str = "com.unitools.app";

/// The fixed set of secrets the app manages. Restricting writes to this
/// allowlist stops the webview from using the command surface to read or write
/// arbitrary OS credentials.
const ALLOWED_IDS: [&str; 3] = ["deepl", "libretranslate", "ai"];

/// Rejects any secret id that is not part of the known allowlist.
fn validate_id(id: &str) -> Result<(), String> {
    if ALLOWED_IDS.contains(&id) {
        Ok(())
    } else {
        Err(format!("Unknown secret id: {id}"))
    }
}

/// Opens a keyring entry for a validated secret id.
fn entry(id: &str) -> Result<Entry, String> {
    validate_id(id)?;
    Entry::new(SERVICE, id).map_err(|error| format!("Could not open the secret store: {error}"))
}

/// Stores (or overwrites) the secret for `id`.
pub fn set_secret(id: &str, value: &str) -> Result<(), String> {
    entry(id)?
        .set_password(value)
        .map_err(|error| format!("Could not save the secret: {error}"))
}

/// Reads the secret for `id`, returning `Ok(None)` when nothing is stored.
pub fn get_secret(id: &str) -> Result<Option<String>, String> {
    match entry(id)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(format!("Could not read the secret: {error}")),
    }
}

/// Deletes the secret for `id`; a missing secret is treated as success.
pub fn delete_secret(id: &str) -> Result<(), String> {
    match entry(id)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(format!("Could not delete the secret: {error}")),
    }
}

/// Best-effort lookup used by the translation / AI command layers to fill an API
/// key from the keychain. Any error (or missing entry) yields `None` so callers
/// fall back to their existing "not configured" messaging.
pub fn lookup(id: &str) -> Option<String> {
    get_secret(id).ok().flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unknown_ids() {
        assert!(validate_id("deepl").is_ok());
        assert!(validate_id("ai").is_ok());
        assert!(validate_id("libretranslate").is_ok());
        assert!(validate_id("anything-else").is_err());
    }

    #[test]
    fn unknown_id_never_touches_the_store() {
        // A rejected id must error before an Entry is ever opened.
        assert!(entry("../etc/passwd").is_err());
        assert!(get_secret("bogus").is_err());
        assert!(set_secret("bogus", "x").is_err());
        assert!(delete_secret("bogus").is_err());
    }

    #[test]
    fn lookup_swallows_errors() {
        // An unknown id resolves to None rather than propagating an error.
        assert_eq!(lookup("bogus"), None);
    }
}

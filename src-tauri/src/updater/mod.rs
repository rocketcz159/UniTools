//! Self-update engine.
//!
//! Wraps the Tauri updater plugin behind the app's own command layer so the
//! frontend talks to it exactly like every other native engine (invoke a
//! command, receive progress on an event channel) instead of using the plugin's
//! JavaScript API directly. HTTP download + signature verification happen in
//! Rust; the update is verified against the public key baked into
//! `tauri.conf.json` before it is ever installed.

pub mod commands;

use serde::Serialize;

/// Metadata about an available update, returned to the UI.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    /// The version offered by the update server.
    pub version: String,
    /// The version currently running.
    pub current_version: String,
    /// Optional release notes / changelog body.
    pub notes: Option<String>,
}

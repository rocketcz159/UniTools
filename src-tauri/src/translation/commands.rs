//! Tauri command layer for the translation engine.
//!
//! The HTTP work runs on a blocking thread (a dedicated `reqwest` blocking
//! client) so the UI stays responsive, streams progress on the shared event
//! channel and resolves cancellation through the shared registry.

use std::time::Duration;

use reqwest::blocking::Client;
use tauri::AppHandle;

use super::{
    clear_cancel, emit_progress, is_cancelled, request_cancel, translate_document, translate_file,
    TranslateConfig, TranslateFileResult, TranslateOutput,
};

/// Generous timeout: a local LLM can take a while to translate a large chunk.
const REQUEST_TIMEOUT_SECS: u64 = 300;

/// Builds the shared blocking HTTP client used for a translation run.
fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .build()
        .map_err(|error| format!("Could not create the HTTP client: {error}"))
}

/// Fills the API key from the OS keychain when the frontend didn't supply one.
/// Keys are stored per provider so they never travel through the webview.
fn resolve_api_key(config: &mut TranslateConfig) {
    let already_set = config
        .api_key
        .as_deref()
        .map(|key| !key.is_empty())
        .unwrap_or(false);
    if already_set {
        return;
    }
    let secret_id = match config.provider.as_str() {
        "deepl" => Some("deepl"),
        "libretranslate" => Some("libretranslate"),
        _ => None,
    };
    if let Some(id) = secret_id {
        config.api_key = crate::secrets::lookup(id);
    }
}

/// Translates `text` from `source` to `target` using the configured backend,
/// returning the translation and any detected source language.
#[tauri::command]
pub async fn translate_text(
    app: AppHandle,
    job_id: String,
    mut config: TranslateConfig,
    text: String,
    source: String,
    target: String,
    format: Option<String>,
) -> Result<TranslateOutput, String> {
    resolve_api_key(&mut config);
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let client = build_client()?;
        translate_document(
            &client,
            &config,
            &text,
            &source,
            &target,
            format.as_deref(),
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Translates a whole document file at `input`, writing the translated result
/// to `output`. The output format follows the input (a PDF becomes plain text);
/// see [`translate_file`] for the supported types.
#[tauri::command]
pub async fn translate_document_file(
    app: AppHandle,
    job_id: String,
    mut config: TranslateConfig,
    input: String,
    output: String,
    source: String,
    target: String,
) -> Result<TranslateFileResult, String> {
    resolve_api_key(&mut config);
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let client = build_client()?;
        translate_file(
            &client,
            &config,
            &input,
            &output,
            &source,
            &target,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Requests cancellation of an in-flight translation job.
#[tauri::command]
pub fn translate_cancel(job_id: String) {
    request_cancel(&job_id);
}

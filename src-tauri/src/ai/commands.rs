//! Tauri command layer for the AI engine.
//!
//! The HTTP work runs on a blocking thread (a dedicated `reqwest` blocking
//! client) so the UI stays responsive, streams progress on the shared event
//! channel and resolves cancellation through the shared registry.

use std::time::Duration;

use reqwest::blocking::Client;
use tauri::AppHandle;

use super::{
    chat_over_document, clear_cancel, emit_progress, extract_tables, is_cancelled, request_cancel,
    summarize_document, AiConfig, ChatMessage, ChatOutput, SummarizeOutput, TablesOutput,
};

/// Generous timeout: a large document or a local LLM can take a while.
const REQUEST_TIMEOUT_SECS: u64 = 300;

/// Builds the shared blocking HTTP client used for an AI run.
fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .build()
        .map_err(|error| format!("Could not create the HTTP client: {error}"))
}

/// Fills the API key from the OS keychain when the frontend didn't supply one,
/// so the key never travels through the webview.
fn resolve_api_key(config: &mut AiConfig) {
    let already_set = config
        .api_key
        .as_deref()
        .map(|key| !key.is_empty())
        .unwrap_or(false);
    if !already_set {
        config.api_key = crate::secrets::lookup("ai");
    }
}

/// Summarizes `text` with the configured backend, returning the summary.
#[tauri::command]
pub async fn ai_summarize(
    app: AppHandle,
    job_id: String,
    mut config: AiConfig,
    text: String,
    length: Option<String>,
    language: Option<String>,
) -> Result<SummarizeOutput, String> {
    resolve_api_key(&mut config);
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let length = length.unwrap_or_else(|| "medium".to_string());
    let language = language.unwrap_or_else(|| "auto".to_string());

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let client = build_client()?;
        summarize_document(
            &client,
            &config,
            &text,
            &length,
            &language,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Answers a conversation grounded in an optional document context.
#[tauri::command]
pub async fn ai_chat(
    job_id: String,
    mut config: AiConfig,
    messages: Vec<ChatMessage>,
    context: Option<String>,
    language: Option<String>,
) -> Result<ChatOutput, String> {
    resolve_api_key(&mut config);
    let cancel_job = job_id.clone();
    let language = language.unwrap_or_else(|| "auto".to_string());

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let client = build_client()?;
        chat_over_document(
            &client,
            &config,
            &messages,
            context.as_deref(),
            &language,
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Extracts tabular data from `text` as CSV using the configured backend.
#[tauri::command]
pub async fn ai_extract_tables(
    job_id: String,
    mut config: AiConfig,
    text: String,
) -> Result<TablesOutput, String> {
    resolve_api_key(&mut config);
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let client = build_client()?;
        extract_tables(&client, &config, &text, || is_cancelled(&cancel_job))
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Requests cancellation of an in-flight AI job.
#[tauri::command]
pub fn ai_cancel(job_id: String) {
    request_cancel(&job_id);
}

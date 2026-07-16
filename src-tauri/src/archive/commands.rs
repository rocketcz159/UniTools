//! Tauri command layer for the archive engine.
//!
//! Commands run CPU-bound compression/decompression on a blocking thread so the
//! UI stays responsive, stream progress on the shared event channel and resolve
//! cancellation through the shared registry.

use tauri::AppHandle;

use super::{
    clear_cancel, create_archive, emit_progress, extract_archive, is_cancelled, request_cancel,
    ArchiveResult,
};

/// Creates an archive at `output` from `inputs` in the given `format`
/// (`zip` | `7z` | `tar` | `targz` | `gzip`). `level` (0–9) tunes deflate/gzip.
#[tauri::command]
pub async fn archive_create(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output: String,
    format: String,
    level: Option<u8>,
) -> Result<ArchiveResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        create_archive(
            &inputs,
            &output,
            &format,
            level,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Extracts the archive at `input` into `output_dir`, returning the created
/// file paths. The format is detected from the input's extension.
#[tauri::command]
pub async fn archive_extract(
    app: AppHandle,
    job_id: String,
    input: String,
    output_dir: String,
) -> Result<Vec<String>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        extract_archive(
            &input,
            &output_dir,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Requests cancellation of an in-flight archive job.
#[tauri::command]
pub fn archive_cancel(job_id: String) {
    request_cancel(&job_id);
}

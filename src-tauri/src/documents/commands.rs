//! Tauri command layer for the document/data conversion engine.
//!
//! Commands run the work on a blocking thread so the UI stays responsive, stream
//! progress through the shared event channel and resolve cancellation via the
//! shared registry.

use tauri::AppHandle;

use super::{
    clear_cancel, csv_to_json_file, emit_progress, is_cancelled, json_to_csv_file, request_cancel,
    ConvertResult,
};

/// Converts a CSV file into a JSON array of objects.
#[tauri::command]
pub async fn doc_csv_to_json(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<ConvertResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        csv_to_json_file(
            &input,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Converts a JSON array of objects into a CSV file.
#[tauri::command]
pub async fn doc_json_to_csv(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<ConvertResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        json_to_csv_file(
            &input,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Requests cancellation of an in-flight document job.
#[tauri::command]
pub fn doc_cancel(job_id: String) {
    request_cancel(&job_id);
}

//! Tauri command layer for the image engine.
//!
//! Commands run CPU-bound decoding/encoding on a blocking thread so the UI
//! stays responsive, stream progress on the shared event channel and resolve
//! cancellation through the shared registry.

use tauri::AppHandle;

use super::{
    clear_cancel, compress_images, convert_images, crop_image, emit_progress, images_to_pdf,
    is_cancelled, read_dimensions, request_cancel, resize_images, transform_images, CropRect,
    ImageCompressResult, ResizeSpec, TransformSpec,
};

/// Converts each image in `inputs` to `format`, written to `output_dir`.
/// Returns the created paths.
#[tauri::command]
pub async fn image_convert(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output_dir: String,
    format: String,
    quality: Option<u8>,
) -> Result<Vec<String>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        convert_images(
            &inputs,
            &output_dir,
            &format,
            quality,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Resizes each image per `spec`, encoding to `format` in `output_dir`.
#[tauri::command]
pub async fn image_resize(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output_dir: String,
    format: String,
    quality: Option<u8>,
    spec: ResizeSpec,
) -> Result<Vec<String>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        resize_images(
            &inputs,
            &output_dir,
            &format,
            quality,
            spec,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Rotates and/or flips each image per `spec`, encoding to `format`.
#[tauri::command]
pub async fn image_transform(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output_dir: String,
    format: String,
    quality: Option<u8>,
    spec: TransformSpec,
) -> Result<Vec<String>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        transform_images(
            &inputs,
            &output_dir,
            &format,
            quality,
            spec,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Crops a single image to `rect`, writing the result to `output`.
#[tauri::command]
pub async fn image_crop(
    job_id: String,
    input: String,
    output: String,
    rect: CropRect,
    quality: Option<u8>,
) -> Result<String, String> {
    let outcome =
        tauri::async_runtime::spawn_blocking(move || crop_image(&input, &output, rect, quality))
            .await
            .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Re-encodes each image at `quality` to shrink it, keeping the source format.
#[tauri::command]
pub async fn image_compress(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output_dir: String,
    quality: u8,
) -> Result<Vec<ImageCompressResult>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        compress_images(
            &inputs,
            &output_dir,
            quality,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Bundles `inputs` into a single PDF at `output`, one page per image.
#[tauri::command]
pub async fn image_to_pdf(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output: String,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        images_to_pdf(
            &inputs,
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

/// Returns the pixel dimensions `[width, height]` of an image (used to seed
/// crop UIs) without fully decoding it.
#[tauri::command]
pub async fn image_dimensions(input: String) -> Result<(u32, u32), String> {
    tauri::async_runtime::spawn_blocking(move || read_dimensions(&input))
        .await
        .map_err(|error| error.to_string())?
}

/// Requests cancellation of an in-flight image job.
#[tauri::command]
pub fn image_cancel(job_id: String) {
    request_cancel(&job_id);
}

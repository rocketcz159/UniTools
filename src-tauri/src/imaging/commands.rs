//! Tauri command layer for the image engine.
//!
//! Commands run CPU-bound decoding/encoding on a blocking thread so the UI
//! stays responsive, stream progress on the shared event channel and resolve
//! cancellation through the shared registry.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use super::{
    clear_cancel, compress_images, convert_images, crop_image, emit_progress, get_or_bind_pdfium,
    images_to_pdf, is_cancelled, pdf_to_images, platform_library_name, read_dimensions,
    request_cancel, resize_images, transform_images, CropRect, ImageCompressResult, RasterFormat,
    ResizeSpec, TransformSpec,
};

/// Resolves the directory holding the Pdfium library, preferring the bundled
/// resource, then the executable's own folder, then the dev `resources` dir.
/// `bind_pdfium` falls back to a system library if none of these contain it.
fn resolve_pdfium_dir(app: &AppHandle) -> PathBuf {
    let library = platform_library_name();
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(resource) = app.path().resource_dir() {
        candidates.push(resource.join("resources"));
        candidates.push(resource);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.to_path_buf());
        }
    }
    let dev_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources");
    candidates.push(dev_dir.clone());

    candidates
        .into_iter()
        .find(|dir| dir.join(&library).exists())
        .unwrap_or(dev_dir)
}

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

/// Rasterises every page of `input` into `output_dir` at `dpi`, one image per
/// page in `format` (JPEG honours `quality`). Returns the created paths.
#[tauri::command]
pub async fn image_from_pdf(
    app: AppHandle,
    job_id: String,
    input: String,
    output_dir: String,
    format: RasterFormat,
    dpi: u32,
    quality: Option<u8>,
) -> Result<Vec<String>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let lib_dir = resolve_pdfium_dir(&app);
    let quality = quality.unwrap_or(90);

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let pdfium = get_or_bind_pdfium(&lib_dir)?;
        pdf_to_images(
            pdfium,
            &input,
            &output_dir,
            format,
            dpi,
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

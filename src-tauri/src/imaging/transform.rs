//! Pure image algorithms: decode → transform → encode.
//!
//! Every function here is free of Tauri types and takes `on_progress` /
//! `should_cancel` closures so it can be unit-tested and reused. Batch
//! operations process one file at a time and report progress per file.

use std::fs;
use std::io::BufWriter;
use std::path::{Path, PathBuf};

use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ImageEncoder, ImageFormat};
use serde::{Deserialize, Serialize};

/// Default JPEG quality when the caller does not specify one.
const DEFAULT_QUALITY: u8 = 85;

/// A resolved output format: how to encode and what file extension to use.
struct TargetFormat {
    format: ImageFormat,
    extension: &'static str,
    is_jpeg: bool,
}

/// Maps a lowercase format name from the frontend to an encodable target.
fn target_format(name: &str) -> Result<TargetFormat, String> {
    let (format, extension, is_jpeg) = match name.to_ascii_lowercase().as_str() {
        "png" => (ImageFormat::Png, "png", false),
        "jpeg" | "jpg" => (ImageFormat::Jpeg, "jpg", true),
        "webp" => (ImageFormat::WebP, "webp", false),
        "bmp" => (ImageFormat::Bmp, "bmp", false),
        "tiff" | "tif" => (ImageFormat::Tiff, "tiff", false),
        "gif" => (ImageFormat::Gif, "gif", false),
        other => return Err(format!("Unsupported output format: {other}")),
    };
    Ok(TargetFormat {
        format,
        extension,
        is_jpeg,
    })
}

/// Loads an image from disk into memory, applying any orientation metadata so
/// the pixels match how the source was intended to be displayed.
fn decode(path: &str) -> Result<DynamicImage, String> {
    image::open(path).map_err(|error| format!("Could not read image \"{path}\": {error}"))
}

/// Reads an image's pixel dimensions without fully decoding it. Used to seed
/// crop UIs with the source size.
pub fn read_dimensions(path: &str) -> Result<(u32, u32), String> {
    image::image_dimensions(path)
        .map_err(|error| format!("Could not read image \"{path}\": {error}"))
}

/// Encodes `image` to `path` in the given format. JPEG honours `quality`
/// (1–100); other formats encode losslessly and ignore it.
fn encode(image: &DynamicImage, path: &Path, target: &TargetFormat, quality: u8) -> Result<(), String> {
    let file = fs::File::create(path)
        .map_err(|error| format!("Could not create \"{}\": {error}", path.display()))?;
    let mut writer = BufWriter::new(file);

    if target.is_jpeg {
        let rgb = image.to_rgb8();
        let encoder = JpegEncoder::new_with_quality(&mut writer, quality.clamp(1, 100));
        encoder
            .write_image(
                rgb.as_raw(),
                rgb.width(),
                rgb.height(),
                image::ExtendedColorType::Rgb8,
            )
            .map_err(|error| format!("Could not encode JPEG: {error}"))?;
    } else {
        image
            .write_to(&mut writer, target.format)
            .map_err(|error| format!("Could not encode image: {error}"))?;
    }
    Ok(())
}

/// Builds the destination path for `input` inside `output_dir` with `extension`.
fn output_path(input: &str, output_dir: &str, extension: &str) -> PathBuf {
    let stem = Path::new(input)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("image");
    Path::new(output_dir).join(format!("{stem}.{extension}"))
}

/// Runs a per-file transform across `inputs`, encoding each result into
/// `output_dir` as `out_format`. Cancellation is checked before each file.
fn run_batch<F>(
    inputs: &[String],
    output_dir: &str,
    out_format: &str,
    quality: u8,
    mut transform: F,
    on_progress: impl Fn(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String>
where
    F: FnMut(DynamicImage) -> Result<DynamicImage, String>,
{
    if inputs.is_empty() {
        return Err("No images were provided.".into());
    }
    let target = target_format(out_format)?;
    fs::create_dir_all(output_dir)
        .map_err(|error| format!("Could not create output folder: {error}"))?;

    let total = inputs.len() as u32;
    let mut outputs = Vec::with_capacity(inputs.len());
    on_progress(0, total);

    for (index, input) in inputs.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }
        let source = decode(input)?;
        let result = transform(source)?;
        let destination = output_path(input, output_dir, target.extension);
        encode(&result, &destination, &target, quality)?;
        outputs.push(destination.to_string_lossy().into_owned());
        on_progress(index as u32 + 1, total);
    }
    Ok(outputs)
}

/// Converts each input to `out_format` (JPEG uses `quality`).
pub fn convert_images(
    inputs: &[String],
    output_dir: &str,
    out_format: &str,
    quality: Option<u8>,
    on_progress: impl Fn(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    run_batch(
        inputs,
        output_dir,
        out_format,
        quality.unwrap_or(DEFAULT_QUALITY),
        Ok,
        on_progress,
        should_cancel,
    )
}

/// How to resize an image. `percent` takes precedence; otherwise `width` /
/// `height` drive the new dimensions (respecting `keep_aspect`).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResizeSpec {
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub percent: Option<f32>,
    #[serde(default)]
    pub keep_aspect: bool,
}

/// Computes the resized image for `spec`, or errors if `spec` is empty.
fn apply_resize(image: DynamicImage, spec: &ResizeSpec) -> Result<DynamicImage, String> {
    let (width, height) = (image.width(), image.height());

    if let Some(percent) = spec.percent {
        if percent <= 0.0 {
            return Err("Resize percentage must be greater than zero.".into());
        }
        let new_width = ((width as f32) * percent / 100.0).round().max(1.0) as u32;
        let new_height = ((height as f32) * percent / 100.0).round().max(1.0) as u32;
        return Ok(image.resize_exact(new_width, new_height, FilterType::Lanczos3));
    }

    match (spec.width, spec.height) {
        (Some(target_width), Some(target_height)) => {
            if spec.keep_aspect {
                Ok(image.resize(target_width, target_height, FilterType::Lanczos3))
            } else {
                Ok(image.resize_exact(target_width, target_height, FilterType::Lanczos3))
            }
        }
        (Some(target_width), None) => {
            let target_height =
                ((height as f32) * (target_width as f32 / width as f32)).round().max(1.0) as u32;
            Ok(image.resize_exact(target_width, target_height, FilterType::Lanczos3))
        }
        (None, Some(target_height)) => {
            let target_width =
                ((width as f32) * (target_height as f32 / height as f32)).round().max(1.0) as u32;
            Ok(image.resize_exact(target_width, target_height, FilterType::Lanczos3))
        }
        (None, None) => Err("Provide a width, a height or a percentage.".into()),
    }
}

/// Resizes each input per `spec`, encoding into `out_format`.
pub fn resize_images(
    inputs: &[String],
    output_dir: &str,
    out_format: &str,
    quality: Option<u8>,
    spec: ResizeSpec,
    on_progress: impl Fn(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    run_batch(
        inputs,
        output_dir,
        out_format,
        quality.unwrap_or(DEFAULT_QUALITY),
        move |image| apply_resize(image, &spec),
        on_progress,
        should_cancel,
    )
}

/// A rotation (clockwise, multiple of 90°) plus optional mirror flips.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransformSpec {
    #[serde(default)]
    pub angle: i64,
    #[serde(default)]
    pub flip_horizontal: bool,
    #[serde(default)]
    pub flip_vertical: bool,
}

/// Applies rotation and flips. The angle is normalised to 0/90/180/270.
fn apply_transform(mut image: DynamicImage, spec: &TransformSpec) -> Result<DynamicImage, String> {
    if spec.angle % 90 != 0 {
        return Err("Rotation must be a multiple of 90 degrees.".into());
    }
    let normalised = ((spec.angle % 360) + 360) % 360;
    image = match normalised {
        90 => image.rotate90(),
        180 => image.rotate180(),
        270 => image.rotate270(),
        _ => image,
    };
    if spec.flip_horizontal {
        image = image.fliph();
    }
    if spec.flip_vertical {
        image = image.flipv();
    }
    Ok(image)
}

/// Rotates and/or flips each input, encoding into `out_format`.
pub fn transform_images(
    inputs: &[String],
    output_dir: &str,
    out_format: &str,
    quality: Option<u8>,
    spec: TransformSpec,
    on_progress: impl Fn(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    run_batch(
        inputs,
        output_dir,
        out_format,
        quality.unwrap_or(DEFAULT_QUALITY),
        move |image| apply_transform(image, &spec),
        on_progress,
        should_cancel,
    )
}

/// A crop rectangle in pixels, measured from the top-left corner.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CropRect {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

/// Crops a single image to `rect` and writes it to `output`, keeping the
/// source format (inferred from the output extension).
pub fn crop_image(
    input: &str,
    output: &str,
    rect: CropRect,
    quality: Option<u8>,
) -> Result<String, String> {
    if rect.width == 0 || rect.height == 0 {
        return Err("Crop width and height must be greater than zero.".into());
    }
    let image = decode(input)?;
    if rect.x + rect.width > image.width() || rect.y + rect.height > image.height() {
        return Err("Crop rectangle is outside the image bounds.".into());
    }
    let cropped = image.crop_imm(rect.x, rect.y, rect.width, rect.height);

    let extension = Path::new(output)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("png");
    let target = target_format(extension)?;
    encode(&cropped, Path::new(output), &target, quality.unwrap_or(DEFAULT_QUALITY))?;
    Ok(output.to_string())
}

/// Byte sizes reported after re-encoding one image during compression.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageCompressResult {
    pub path: String,
    pub input_bytes: u64,
    pub output_bytes: u64,
}

/// Re-encodes each input at a lower `quality` to shrink it, preserving the
/// original format. Most effective for JPEG/WebP sources.
pub fn compress_images(
    inputs: &[String],
    output_dir: &str,
    quality: u8,
    on_progress: impl Fn(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<ImageCompressResult>, String> {
    if inputs.is_empty() {
        return Err("No images were provided.".into());
    }
    fs::create_dir_all(output_dir)
        .map_err(|error| format!("Could not create output folder: {error}"))?;

    let total = inputs.len() as u32;
    let mut results = Vec::with_capacity(inputs.len());
    on_progress(0, total);

    for (index, input) in inputs.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }
        let input_bytes = fs::metadata(input).map(|meta| meta.len()).unwrap_or(0);
        let extension = Path::new(input)
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("png");
        let target = target_format(extension)?;
        let image = decode(input)?;
        let destination = output_path(input, output_dir, target.extension);
        encode(&image, &destination, &target, quality)?;
        let output_bytes = fs::metadata(&destination).map(|meta| meta.len()).unwrap_or(0);
        results.push(ImageCompressResult {
            path: destination.to_string_lossy().into_owned(),
            input_bytes,
            output_bytes,
        });
        on_progress(index as u32 + 1, total);
    }
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resize_by_percent_scales_both_dimensions() {
        let image = DynamicImage::new_rgb8(100, 50);
        let spec = ResizeSpec {
            width: None,
            height: None,
            percent: Some(50.0),
            keep_aspect: false,
        };
        let resized = apply_resize(image, &spec).unwrap();
        assert_eq!((resized.width(), resized.height()), (50, 25));
    }

    #[test]
    fn resize_by_width_keeps_aspect_ratio() {
        let image = DynamicImage::new_rgb8(200, 100);
        let spec = ResizeSpec {
            width: Some(100),
            height: None,
            percent: None,
            keep_aspect: false,
        };
        let resized = apply_resize(image, &spec).unwrap();
        assert_eq!((resized.width(), resized.height()), (100, 50));
    }

    #[test]
    fn resize_without_target_errors() {
        let image = DynamicImage::new_rgb8(10, 10);
        let spec = ResizeSpec {
            width: None,
            height: None,
            percent: None,
            keep_aspect: false,
        };
        assert!(apply_resize(image, &spec).is_err());
    }

    #[test]
    fn rotate_90_swaps_dimensions() {
        let image = DynamicImage::new_rgb8(30, 10);
        let spec = TransformSpec {
            angle: 90,
            flip_horizontal: false,
            flip_vertical: false,
        };
        let rotated = apply_transform(image, &spec).unwrap();
        assert_eq!((rotated.width(), rotated.height()), (10, 30));
    }

    #[test]
    fn rotate_negative_angle_normalises() {
        let image = DynamicImage::new_rgb8(30, 10);
        let spec = TransformSpec {
            angle: -90,
            flip_horizontal: false,
            flip_vertical: false,
        };
        let rotated = apply_transform(image, &spec).unwrap();
        assert_eq!((rotated.width(), rotated.height()), (10, 30));
    }

    #[test]
    fn rotate_non_multiple_errors() {
        let image = DynamicImage::new_rgb8(10, 10);
        let spec = TransformSpec {
            angle: 45,
            flip_horizontal: false,
            flip_vertical: false,
        };
        assert!(apply_transform(image, &spec).is_err());
    }

    #[test]
    fn unsupported_format_is_rejected() {
        assert!(target_format("psd").is_err());
    }
}

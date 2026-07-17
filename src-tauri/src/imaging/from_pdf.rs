//! Native PDF → image rasterisation built on Pdfium (via `pdfium-render`).
//!
//! Pdfium is the C++ renderer used by Chromium; `pdfium-render` binds to it at
//! run-time, so a platform Pdfium library (`pdfium.dll` on Windows) must be
//! reachable — either bundled next to the app or installed system-wide. Each
//! page is rendered to a bitmap at the requested DPI and encoded as PNG or JPEG.
//!
//! The algorithm is Tauri-free (it takes the library directory plus the usual
//! `on_progress` / `should_cancel` closures) so it can be unit-tested directly.

use std::fs;
use std::io::BufWriter;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageEncoder, ImageFormat};
use pdfium_render::prelude::*;
use serde::Deserialize;

const CANCELLED: &str = "Operation cancelled.";
/// PDF user-space units are 1/72 inch, so DPI ÷ 72 is the render scale factor.
const PDF_UNITS_PER_INCH: f32 = 72.0;
const MIN_DPI: u32 = 36;
const MAX_DPI: u32 = 600;

/// Output raster format for exported pages.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RasterFormat {
    Png,
    Jpeg,
}

impl RasterFormat {
    fn extension(self) -> &'static str {
        match self {
            RasterFormat::Png => "png",
            RasterFormat::Jpeg => "jpg",
        }
    }
}

/// Process-wide Pdfium instance. `pdfium-render` (with its default `thread_safe`
/// feature) stores its library bindings in a global that may only be set once,
/// so the instance must be created a single time and reused for every job.
static PDFIUM: OnceLock<Result<Pdfium, String>> = OnceLock::new();

/// Binds to the Pdfium library in `lib_dir`, falling back to a system-installed
/// library. Returns a friendly error when no Pdfium library can be loaded.
fn bind_pdfium(lib_dir: &Path) -> Result<Pdfium, String> {
    let path = Pdfium::pdfium_platform_library_name_at_path(lib_dir);
    let bindings = Pdfium::bind_to_library(path)
        .or_else(|_| Pdfium::bind_to_system_library())
        .map_err(|error| format!("Could not load the PDF rendering library: {error}"))?;
    Ok(Pdfium::new(bindings))
}

/// Returns the shared Pdfium instance, binding it (once) from `lib_dir` on first
/// use. Subsequent calls reuse the same instance regardless of `lib_dir`.
pub fn get_or_bind_pdfium(lib_dir: &Path) -> Result<&'static Pdfium, String> {
    PDFIUM
        .get_or_init(|| bind_pdfium(lib_dir))
        .as_ref()
        .map_err(Clone::clone)
}

/// The platform-specific Pdfium library filename (e.g. `pdfium.dll`).
pub fn platform_library_name() -> PathBuf {
    Pdfium::pdfium_platform_library_name().into()
}

/// Encodes `image` to `path` as PNG or JPEG (JPEG honours `quality`, 1–100).
fn save_image(
    image: &DynamicImage,
    path: &Path,
    format: RasterFormat,
    quality: u8,
) -> Result<(), String> {
    let file = fs::File::create(path)
        .map_err(|error| format!("Could not create \"{}\": {error}", path.display()))?;
    let mut writer = BufWriter::new(file);
    match format {
        RasterFormat::Jpeg => {
            let rgb = image.to_rgb8();
            JpegEncoder::new_with_quality(&mut writer, quality.clamp(1, 100))
                .write_image(
                    rgb.as_raw(),
                    rgb.width(),
                    rgb.height(),
                    image::ExtendedColorType::Rgb8,
                )
                .map_err(|error| format!("Could not encode JPEG: {error}"))
        }
        RasterFormat::Png => image
            .write_to(&mut writer, ImageFormat::Png)
            .map_err(|error| format!("Could not encode PNG: {error}")),
    }
}

/// Builds `<stem>-page-NN.<ext>` inside `output_dir`, zero-padded to `digits`.
fn page_output_path(
    stem: &str,
    output_dir: &str,
    index: usize,
    digits: usize,
    ext: &str,
) -> PathBuf {
    let number = format!("{:0digits$}", index + 1, digits = digits);
    Path::new(output_dir).join(format!("{stem}-page-{number}.{ext}"))
}

/// Renders every page of `input` to an image in `output_dir` at `dpi`, encoded
/// as `format` (JPEG uses `quality`), using the shared `pdfium` instance.
/// Returns the created paths in page order. Reports progress per page and
/// aborts cleanly on cancellation.
pub fn pdf_to_images(
    pdfium: &Pdfium,
    input: &str,
    output_dir: &str,
    format: RasterFormat,
    dpi: u32,
    quality: u8,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let document = pdfium
        .load_pdf_from_file(input, None)
        .map_err(|error| format!("Could not open the PDF: {error}"))?;
    let pages = document.pages();
    let total = pages.len() as u32;
    if total == 0 {
        return Err("The selected PDF has no pages.".to_string());
    }

    fs::create_dir_all(output_dir)
        .map_err(|error| format!("Could not create output folder: {error}"))?;

    let scale = (dpi.clamp(MIN_DPI, MAX_DPI) as f32) / PDF_UNITS_PER_INCH;
    let config = PdfRenderConfig::new()
        .scale_page_by_factor(scale)
        .render_annotations(true);
    let stem = Path::new(input)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("page");
    let digits = total.to_string().len();

    let mut outputs = Vec::with_capacity(total as usize);
    on_progress(0, total);
    for (index, page) in pages.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }
        let image = page
            .render_with_config(&config)
            .and_then(|bitmap| bitmap.as_image())
            .map_err(|error| format!("Could not render page {}: {error}", index + 1))?;
        let destination = page_output_path(stem, output_dir, index, digits, format.extension());
        save_image(&image, &destination, format, quality)?;
        outputs.push(destination.to_string_lossy().into_owned());
        on_progress(index as u32 + 1, total);
    }
    Ok(outputs)
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Document, Object, Stream};

    /// Directory that holds the dev Pdfium library (`src-tauri/resources`).
    fn dev_lib_dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources")
    }

    /// True when a Pdfium library is available for the test to bind to.
    fn pdfium_available() -> bool {
        get_or_bind_pdfium(&dev_lib_dir()).is_ok()
    }

    fn sample_pdf(pages: u32) -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let mut kids = Vec::new();
        for _ in 0..pages {
            let content = Content {
                operations: vec![Operation::new("BT", vec![]), Operation::new("ET", vec![])],
            };
            let content_id =
                doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
            let page_id = doc.add_object(dictionary! {
                "Type" => "Page",
                "Parent" => pages_id,
                "Contents" => content_id,
                "MediaBox" => vec![0.into(), 0.into(), 300.into(), 400.into()],
            });
            kids.push(page_id.into());
        }
        let count = kids.len() as u32;
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => kids,
                "Count" => count,
            }),
        );
        let catalog_id = doc.add_object(dictionary! {
            "Type" => "Catalog",
            "Pages" => pages_id,
        });
        doc.trailer.set("Root", catalog_id);
        doc
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(name);
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn renders_each_page_to_an_image() {
        // Skip when no Pdfium library is present (e.g. CI without the binary).
        if !pdfium_available() {
            eprintln!("skipping: Pdfium library not available");
            return;
        }
        let input = std::env::temp_dir().join("unitools_from_pdf.pdf");
        let output = temp_dir("unitools_from_pdf_out");
        sample_pdf(2).save(&input).unwrap();

        let pdfium = get_or_bind_pdfium(&dev_lib_dir()).unwrap();
        let mut progress = 0u32;
        let outputs = pdf_to_images(
            pdfium,
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            RasterFormat::Png,
            96,
            90,
            |done, _| progress = done,
            || false,
        )
        .unwrap();

        assert_eq!(outputs.len(), 2);
        assert_eq!(progress, 2);
        // Each output is a real, decodable image with sensible dimensions.
        let (width, height) = image::image_dimensions(&outputs[0]).unwrap();
        assert!(width > 0 && height > 0);
    }

    #[test]
    fn cancellation_stops_before_rendering() {
        if !pdfium_available() {
            eprintln!("skipping: Pdfium library not available");
            return;
        }
        let input = std::env::temp_dir().join("unitools_from_pdf_cancel.pdf");
        let output = temp_dir("unitools_from_pdf_cancel_out");
        sample_pdf(1).save(&input).unwrap();

        let pdfium = get_or_bind_pdfium(&dev_lib_dir()).unwrap();
        let error = pdf_to_images(
            pdfium,
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            RasterFormat::Png,
            96,
            90,
            |_, _| {},
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
    }
}

//! Bundles a set of images into a single PDF.
//!
//! Each image becomes its own page sized to the image (1 pixel = 1 point) and
//! is embedded as a JPEG image XObject via the `DCTDecode` filter, which keeps
//! the resulting PDF small without re-deflating already-compressed data.

use image::codecs::jpeg::JpegEncoder;
use image::{ExtendedColorType, GenericImageView, ImageEncoder};
use lopdf::content::{Content, Operation};
use lopdf::{dictionary, Document, Object, Stream};

/// Quality used when re-encoding each source image as an embedded JPEG.
const EMBED_QUALITY: u8 = 90;

/// Builds a PDF at `output` containing one page per input image, in order.
pub fn images_to_pdf(
    inputs: &[String],
    output: &str,
    on_progress: impl Fn(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<String, String> {
    if inputs.is_empty() {
        return Err("No images were provided.".into());
    }

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let total = inputs.len() as u32;
    let mut page_ids = Vec::with_capacity(inputs.len());
    on_progress(0, total);

    for (index, input) in inputs.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }

        let image =
            image::open(input).map_err(|error| format!("Could not read \"{input}\": {error}"))?;
        let (width, height) = image.dimensions();
        let rgb = image.to_rgb8();

        let mut jpeg = Vec::new();
        JpegEncoder::new_with_quality(&mut jpeg, EMBED_QUALITY)
            .write_image(rgb.as_raw(), width, height, ExtendedColorType::Rgb8)
            .map_err(|error| format!("Could not encode image: {error}"))?;

        let image_dict = dictionary! {
            "Type" => "XObject",
            "Subtype" => "Image",
            "Width" => width as i64,
            "Height" => height as i64,
            "ColorSpace" => "DeviceRGB",
            "BitsPerComponent" => 8_i64,
            "Filter" => "DCTDecode",
        };
        let image_id = doc.add_object(Stream::new(image_dict, jpeg));

        let content = Content {
            operations: vec![
                Operation::new("q", vec![]),
                Operation::new(
                    "cm",
                    vec![
                        Object::Real(width as f32),
                        Object::Real(0.0),
                        Object::Real(0.0),
                        Object::Real(height as f32),
                        Object::Real(0.0),
                        Object::Real(0.0),
                    ],
                ),
                Operation::new("Do", vec![Object::Name(b"Im0".to_vec())]),
                Operation::new("Q", vec![]),
            ],
        };
        let content_bytes = content
            .encode()
            .map_err(|error| format!("Could not build page content: {error}"))?;
        let content_id = doc.add_object(Stream::new(dictionary! {}, content_bytes));

        let page_dict = dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![
                Object::Integer(0),
                Object::Integer(0),
                Object::Integer(width as i64),
                Object::Integer(height as i64),
            ],
            "Contents" => content_id,
            "Resources" => dictionary! {
                "XObject" => dictionary! { "Im0" => image_id },
            },
        };
        page_ids.push(doc.add_object(page_dict));
        on_progress(index as u32 + 1, total);
    }

    let kids: Vec<Object> = page_ids.iter().map(|id| Object::Reference(*id)).collect();
    let pages = dictionary! {
        "Type" => "Pages",
        "Count" => page_ids.len() as i64,
        "Kids" => kids,
    };
    doc.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);

    doc.save(output)
        .map_err(|error| format!("Could not save PDF: {error}"))?;
    Ok(output.to_string())
}

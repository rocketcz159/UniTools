//! Native PDF text watermarking built on `lopdf`.
//!
//! A diagonal, semi-transparent text stamp is drawn on top of every page. For
//! each page the engine makes sure a Helvetica font and a translucent graphics
//! state live in the page's resources, then appends a self-contained content
//! stream (`q … Q`) that rotates the text 45° and centres it on the page. The
//! original content is untouched, so this is lossless with respect to the source.

use lopdf::content::{Content, Operation};
use lopdf::{dictionary, Dictionary, Document, Object, ObjectId, Stream};

const CANCELLED: &str = "Operation cancelled.";
/// Resource names the watermark stream references (unlikely to collide).
const FONT_NAME: &[u8] = b"F_UnitoolsWm";
const GSTATE_NAME: &[u8] = b"GS_UnitoolsWm";
const DEFAULT_WIDTH: f64 = 595.0;
const DEFAULT_HEIGHT: f64 = 842.0;

/// Reads a PDF number object as an `f64` (integers and reals).
fn number_as_f64(object: &Object) -> Option<f64> {
    match object {
        Object::Integer(value) => Some(*value as f64),
        Object::Real(value) => Some(*value as f64),
        _ => None,
    }
}

/// Resolves a page's media box size, walking the parent chain for an inherited
/// box and falling back to A4 when none is declared.
fn page_size(doc: &Document, page_id: ObjectId) -> (f64, f64) {
    let mut current = Some(page_id);
    while let Some(id) = current {
        let Ok(dict) = doc.get_object(id).and_then(Object::as_dict) else {
            break;
        };
        if let Ok(media_box) = dict.get(b"MediaBox").and_then(Object::as_array) {
            if media_box.len() == 4 {
                let values: Vec<f64> = media_box.iter().filter_map(number_as_f64).collect();
                if values.len() == 4 {
                    return ((values[2] - values[0]).abs(), (values[3] - values[1]).abs());
                }
            }
        }
        current = dict.get(b"Parent").and_then(Object::as_reference).ok();
    }
    (DEFAULT_WIDTH, DEFAULT_HEIGHT)
}

/// Finds the resources dictionary a page inherits from its ancestors, returning
/// an owned clone (or an empty dictionary when none exists).
fn inherited_resources(doc: &Document, page_id: ObjectId) -> Dictionary {
    let mut current = doc
        .get_object(page_id)
        .and_then(Object::as_dict)
        .ok()
        .and_then(|dict| dict.get(b"Parent").and_then(Object::as_reference).ok());
    while let Some(id) = current {
        let Ok(dict) = doc.get_object(id).and_then(Object::as_dict) else {
            break;
        };
        match dict.get(b"Resources").ok() {
            Some(Object::Dictionary(resources)) => return resources.clone(),
            Some(Object::Reference(reference)) => {
                if let Ok(resources) = doc.get_object(*reference).and_then(Object::as_dict) {
                    return resources.clone();
                }
            }
            _ => {}
        }
        current = dict.get(b"Parent").and_then(Object::as_reference).ok();
    }
    Dictionary::new()
}

/// Ensures the page owns a resources dictionary (normalising inline/inherited
/// forms to a referenced object) and returns its id.
fn ensure_resources_id(doc: &mut Document, page_id: ObjectId) -> Result<ObjectId, String> {
    enum ResourceState {
        Referenced(ObjectId),
        Inline(Dictionary),
        Missing,
    }

    let state = {
        let page = doc
            .get_object(page_id)
            .and_then(Object::as_dict)
            .map_err(|_| "PDF page is malformed.".to_string())?;
        match page.get(b"Resources").ok() {
            Some(Object::Reference(id)) => ResourceState::Referenced(*id),
            Some(Object::Dictionary(dict)) => ResourceState::Inline(dict.clone()),
            _ => ResourceState::Missing,
        }
    };

    let resources_id = match state {
        ResourceState::Referenced(id) => id,
        ResourceState::Inline(dict) => {
            let id = doc.add_object(dict);
            set_page_reference(doc, page_id, "Resources", id)?;
            id
        }
        ResourceState::Missing => {
            let dict = inherited_resources(doc, page_id);
            let id = doc.add_object(dict);
            set_page_reference(doc, page_id, "Resources", id)?;
            id
        }
    };
    Ok(resources_id)
}

/// Sets `key` on the page dictionary to a reference to `target`.
fn set_page_reference(
    doc: &mut Document,
    page_id: ObjectId,
    key: &str,
    target: ObjectId,
) -> Result<(), String> {
    doc.get_object_mut(page_id)
        .and_then(Object::as_dict_mut)
        .map_err(|_| "PDF page is malformed.".to_string())?
        .set(key, Object::Reference(target));
    Ok(())
}

/// Reads an existing sub-dictionary (`Font` / `ExtGState`) from resources as an
/// owned value, resolving a reference or defaulting to empty.
fn owned_subdict(doc: &Document, resources_id: ObjectId, key: &[u8]) -> Dictionary {
    let Ok(resources) = doc.get_object(resources_id).and_then(Object::as_dict) else {
        return Dictionary::new();
    };
    match resources.get(key).ok() {
        Some(Object::Dictionary(dict)) => dict.clone(),
        Some(Object::Reference(reference)) => doc
            .get_object(*reference)
            .and_then(Object::as_dict)
            .map(Clone::clone)
            .unwrap_or_default(),
        _ => Dictionary::new(),
    }
}

/// Registers the watermark font + translucent graphics state in the page's
/// resources, adding the font object once and reusing it for every page.
fn register_resources(
    doc: &mut Document,
    page_id: ObjectId,
    font_id: ObjectId,
    opacity: f32,
) -> Result<(), String> {
    let resources_id = ensure_resources_id(doc, page_id)?;

    let mut fonts = owned_subdict(doc, resources_id, b"Font");
    fonts.set(FONT_NAME, Object::Reference(font_id));

    let mut graphics_states = owned_subdict(doc, resources_id, b"ExtGState");
    let mut gstate = Dictionary::new();
    gstate.set("Type", Object::Name(b"ExtGState".to_vec()));
    gstate.set("ca", Object::Real(opacity));
    gstate.set("CA", Object::Real(opacity));
    graphics_states.set(GSTATE_NAME, Object::Dictionary(gstate));

    let resources = doc
        .get_object_mut(resources_id)
        .and_then(Object::as_dict_mut)
        .map_err(|_| "PDF resources are malformed.".to_string())?;
    resources.set("Font", Object::Dictionary(fonts));
    resources.set("ExtGState", Object::Dictionary(graphics_states));
    Ok(())
}

/// Builds the watermark content stream for one page of the given size.
fn watermark_stream(text: &str, width: f64, height: f64) -> Stream {
    // Scale the font so the text roughly spans the page diagonal, then clamp.
    let glyph_count = text.chars().count().max(1) as f64;
    let diagonal = (width * width + height * height).sqrt();
    let font_size = (0.85 * diagonal / (glyph_count * 0.5)).clamp(12.0, 120.0);

    let text_width = glyph_count * font_size * 0.5;
    let cos = std::f64::consts::FRAC_1_SQRT_2; // cos 45° = sin 45°
    let start_x = width / 2.0 - text_width / 2.0 * cos;
    let start_y = height / 2.0 - text_width / 2.0 * cos;

    let operations = vec![
        Operation::new("q", vec![]),
        Operation::new("gs", vec![Object::Name(GSTATE_NAME.to_vec())]),
        Operation::new(
            "rg",
            vec![Object::Real(0.5), Object::Real(0.5), Object::Real(0.5)],
        ),
        Operation::new("BT", vec![]),
        Operation::new(
            "Tf",
            vec![Object::Name(FONT_NAME.to_vec()), Object::Real(font_size as f32)],
        ),
        Operation::new(
            "Tm",
            vec![
                Object::Real(cos as f32),
                Object::Real(cos as f32),
                Object::Real(-cos as f32),
                Object::Real(cos as f32),
                Object::Real(start_x as f32),
                Object::Real(start_y as f32),
            ],
        ),
        Operation::new("Tj", vec![Object::string_literal(text)]),
        Operation::new("ET", vec![]),
        Operation::new("Q", vec![]),
    ];

    Stream::new(dictionary! {}, Content { operations }.encode().unwrap_or_default())
}

/// Appends `stream_id` to a page's content streams so the watermark draws on top.
fn append_content(doc: &mut Document, page_id: ObjectId, stream_id: ObjectId) -> Result<(), String> {
    enum ContentsState {
        Single(ObjectId),
        Many(Vec<Object>),
        Empty,
    }

    let state = {
        let page = doc
            .get_object(page_id)
            .and_then(Object::as_dict)
            .map_err(|_| "PDF page is malformed.".to_string())?;
        match page.get(b"Contents").ok() {
            Some(Object::Reference(id)) => ContentsState::Single(*id),
            Some(Object::Array(array)) => ContentsState::Many(array.clone()),
            _ => ContentsState::Empty,
        }
    };

    let new_contents = match state {
        ContentsState::Single(existing) => Object::Array(vec![
            Object::Reference(existing),
            Object::Reference(stream_id),
        ]),
        ContentsState::Many(mut array) => {
            array.push(Object::Reference(stream_id));
            Object::Array(array)
        }
        ContentsState::Empty => Object::Reference(stream_id),
    };

    doc.get_object_mut(page_id)
        .and_then(Object::as_dict_mut)
        .map_err(|_| "PDF page is malformed.".to_string())?
        .set("Contents", new_contents);
    Ok(())
}

/// Stamps `text` diagonally across every page of `input` and writes the result
/// to `output`. `opacity` (0–1) controls the stamp's translucency. Reports
/// progress per page and aborts cleanly on cancellation.
pub fn watermark_document(
    input: &str,
    output: &str,
    text: &str,
    opacity: f32,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("Enter the watermark text.".to_string());
    }
    let opacity = opacity.clamp(0.05, 1.0);

    let mut doc =
        Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;
    let page_ids: Vec<ObjectId> = doc.get_pages().into_values().collect();
    let total = page_ids.len() as u32;
    if total == 0 {
        return Err("The selected PDF has no pages.".to_string());
    }

    let font_id = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });

    for (index, &page_id) in page_ids.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }

        register_resources(&mut doc, page_id, font_id, opacity)?;
        let (width, height) = page_size(&doc, page_id);
        let stream = watermark_stream(trimmed, width, height);
        let stream_id = doc.add_object(stream);
        append_content(&mut doc, page_id, stream_id)?;

        on_progress(index as u32 + 1, total);
    }

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    doc.save(output)
        .map_err(|error| format!("Could not save the watermarked PDF: {error}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Stream};

    /// Builds a PDF whose pages each show a line of Helvetica text.
    fn text_pdf(lines: &[&str]) -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let font_id = doc.add_object(dictionary! {
            "Type" => "Font",
            "Subtype" => "Type1",
            "BaseFont" => "Helvetica",
        });

        let mut kids = Vec::new();
        for line in lines {
            let content = Content {
                operations: vec![
                    Operation::new("BT", vec![]),
                    Operation::new("Tf", vec!["F1".into(), 12.into()]),
                    Operation::new("Td", vec![72.into(), 720.into()]),
                    Operation::new("Tj", vec![Object::string_literal(*line)]),
                    Operation::new("ET", vec![]),
                ],
            };
            let content_id =
                doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
            let page_id = doc.add_object(dictionary! {
                "Type" => "Page",
                "Parent" => pages_id,
                "Contents" => content_id,
                "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
                "Resources" => dictionary! {
                    "Font" => dictionary! { "F1" => font_id },
                },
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

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn stamps_every_page_with_extractable_text() {
        let input = temp_path("unitools_wm_in.pdf");
        let output = temp_path("unitools_wm_out.pdf");
        text_pdf(&["Body one", "Body two"]).save(&input).unwrap();

        let mut progress = 0u32;
        watermark_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "CONFIDENTIAL",
            0.3,
            |done, _| progress = done,
            || false,
        )
        .unwrap();
        assert_eq!(progress, 2);

        let stamped = Document::load(&output).unwrap();
        assert_eq!(stamped.get_pages().len(), 2);
        // The watermark text is real page content, so it is extractable.
        let page_numbers: Vec<u32> = stamped.get_pages().keys().copied().collect();
        let text = stamped.extract_text(&page_numbers).unwrap();
        assert!(text.contains("CONFIDENTIAL"));
        // The original text is preserved.
        assert!(text.contains("Body one"));
    }

    #[test]
    fn rejects_empty_text() {
        let input = temp_path("unitools_wm_empty.pdf");
        text_pdf(&["x"]).save(&input).unwrap();
        let error = watermark_document(
            input.to_str().unwrap(),
            "out.pdf",
            "   ",
            0.3,
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("watermark text"));
    }

    #[test]
    fn cancellation_stops_before_writing() {
        let input = temp_path("unitools_wm_cancel_in.pdf");
        let output = temp_path("unitools_wm_cancel_out.pdf");
        let _ = std::fs::remove_file(&output);
        text_pdf(&["a", "b"]).save(&input).unwrap();

        let error = watermark_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "DRAFT",
            0.3,
            |_, _| {},
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
        assert!(!output.exists());
    }
}

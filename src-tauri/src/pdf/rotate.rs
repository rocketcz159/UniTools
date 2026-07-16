//! Native PDF page rotation built on `lopdf`.
//!
//! Rotation is applied by adjusting each target page's `/Rotate` entry, so page
//! content and resources are untouched. The angle is normalised into `0..360`
//! and negative angles rotate counter-clockwise.

use std::collections::HashSet;

use lopdf::Document;

use super::split::expand_pages;
use super::PageRange;

/// Rotates the selected pages of `input` by `angle` degrees (a multiple of 90)
/// and writes the result to `output`. An empty `ranges` list rotates all pages.
/// Reports progress per page and aborts cleanly on cancellation.
pub fn rotate_document(
    input: &str,
    output: &str,
    angle: i64,
    ranges: &[PageRange],
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    if angle % 90 != 0 {
        return Err("Rotation must be a multiple of 90 degrees.".to_string());
    }

    let mut doc =
        Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;
    let pages = doc.get_pages();
    let page_count = pages.len() as u32;
    if page_count == 0 {
        return Err("The selected PDF has no pages.".to_string());
    }

    let targets: HashSet<u32> = expand_pages(ranges, page_count)?.into_iter().collect();
    let total = targets.len() as u32;
    let mut done = 0u32;

    for (number, page_id) in pages {
        if !targets.contains(&number) {
            continue;
        }
        if should_cancel() {
            return Err("Operation cancelled.".to_string());
        }

        let page_dict = doc
            .get_object_mut(page_id)
            .and_then(|object| object.as_dict_mut())
            .map_err(|error| format!("Malformed page {number}: {error}"))?;
        let current = page_dict
            .get(b"Rotate")
            .and_then(|object| object.as_i64())
            .unwrap_or(0);
        page_dict.set("Rotate", (current + angle).rem_euclid(360));

        done += 1;
        on_progress(done, total);
    }

    doc.save(output)
        .map_err(|error| format!("Could not save the rotated PDF: {error}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Object, Stream};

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
                "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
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

    fn rotation_of(doc: &Document, page_number: u32) -> i64 {
        let page_id = doc.get_pages()[&page_number];
        doc.get_object(page_id)
            .unwrap()
            .as_dict()
            .unwrap()
            .get(b"Rotate")
            .and_then(|object| object.as_i64())
            .unwrap_or(0)
    }

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn rotates_all_pages_and_normalises_negative_angles() {
        let input = temp_path("unitools_rotate_in.pdf");
        let output = temp_path("unitools_rotate_out.pdf");
        sample_pdf(2).save(&input).unwrap();

        rotate_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            -90,
            &[],
            |_, _| {},
            || false,
        )
        .unwrap();

        let rotated = Document::load(&output).unwrap();
        assert_eq!(rotation_of(&rotated, 1), 270);
        assert_eq!(rotation_of(&rotated, 2), 270);
    }

    #[test]
    fn rotates_only_selected_pages() {
        let input = temp_path("unitools_rotate_sel_in.pdf");
        let output = temp_path("unitools_rotate_sel_out.pdf");
        sample_pdf(3).save(&input).unwrap();

        rotate_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            90,
            &[PageRange { start: 2, end: 2 }],
            |_, _| {},
            || false,
        )
        .unwrap();

        let rotated = Document::load(&output).unwrap();
        assert_eq!(rotation_of(&rotated, 1), 0);
        assert_eq!(rotation_of(&rotated, 2), 90);
        assert_eq!(rotation_of(&rotated, 3), 0);
    }

    #[test]
    fn rejects_non_right_angle() {
        let error = rotate_document("in.pdf", "out.pdf", 45, &[], |_, _| {}, || false)
            .unwrap_err();
        assert!(error.contains("multiple of 90"));
    }
}

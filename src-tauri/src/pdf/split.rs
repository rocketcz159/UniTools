//! Native PDF split built on `lopdf`.
//!
//! Each requested page range becomes its own output document. A range is
//! produced by cloning the loaded document, deleting every page outside the
//! range and pruning the now-unused objects, which keeps page resources and
//! document metadata intact.

use std::path::Path;

use lopdf::Document;

/// An inclusive, 1-based page range (e.g. pages 2 through 5).
#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageRange {
    pub start: u32,
    pub end: u32,
}

fn file_stem(path: &str) -> String {
    Path::new(path)
        .file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_else(|| "document".to_string())
}

/// Validates the requested ranges against the real page count, or falls back to
/// one range per page when the caller passed none.
fn resolve_ranges(ranges: &[PageRange], page_count: u32) -> Result<Vec<PageRange>, String> {
    if ranges.is_empty() {
        return Ok((1..=page_count)
            .map(|page| PageRange {
                start: page,
                end: page,
            })
            .collect());
    }

    for range in ranges {
        if range.start < 1 || range.end < range.start || range.end > page_count {
            return Err(format!(
                "Invalid page range {}-{}: the document has {page_count} page(s).",
                range.start, range.end
            ));
        }
    }
    Ok(ranges.to_vec())
}

/// Expands the requested ranges into a sorted, de-duplicated list of 1-based
/// page numbers. An empty range list selects every page. Shared by operations
/// that act on a page selection (rotate, organize).
pub(crate) fn expand_pages(ranges: &[PageRange], page_count: u32) -> Result<Vec<u32>, String> {
    let ranges = resolve_ranges(ranges, page_count)?;
    let mut pages: Vec<u32> = ranges
        .iter()
        .flat_map(|range| range.start..=range.end)
        .collect();
    pages.sort_unstable();
    pages.dedup();
    Ok(pages)
}

fn output_name(stem: &str, range: PageRange) -> String {
    if range.start == range.end {
        format!("{stem}_page_{}.pdf", range.start)
    } else {
        format!("{stem}_pages_{}-{}.pdf", range.start, range.end)
    }
}

/// Writes one PDF per requested range into `output_dir`, returning the created
/// paths. Reports progress per range and aborts cleanly on cancellation.
pub fn split_document(
    input: &str,
    output_dir: &str,
    ranges: &[PageRange],
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    let base = Document::load(input)
        .map_err(|error| format!("Could not open the PDF: {error}"))?;
    let page_count = base.get_pages().len() as u32;
    if page_count == 0 {
        return Err("The selected PDF has no pages.".to_string());
    }

    let ranges = resolve_ranges(ranges, page_count)?;
    let stem = file_stem(input);
    let total = ranges.len() as u32;
    let mut outputs = Vec::with_capacity(ranges.len());

    for (index, range) in ranges.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".to_string());
        }

        let mut doc = base.clone();
        let to_delete: Vec<u32> = (1..=page_count)
            .filter(|page| *page < range.start || *page > range.end)
            .collect();
        doc.delete_pages(&to_delete);
        doc.prune_objects();

        let path = Path::new(output_dir).join(output_name(&stem, *range));
        doc.save(&path)
            .map_err(|error| format!("Could not save \"{}\": {error}", path.display()))?;
        outputs.push(path.to_string_lossy().into_owned());

        on_progress(index as u32 + 1, total);
    }

    Ok(outputs)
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

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(name);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn splits_into_individual_pages() {
        let dir = temp_dir("unitools_split_each");
        let input = dir.join("in.pdf");
        sample_pdf(3).save(&input).unwrap();

        let outputs = split_document(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            &[],
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(outputs.len(), 3);
        for path in outputs {
            assert_eq!(Document::load(&path).unwrap().get_pages().len(), 1);
        }
    }

    #[test]
    fn splits_by_custom_ranges() {
        let dir = temp_dir("unitools_split_ranges");
        let input = dir.join("in.pdf");
        sample_pdf(4).save(&input).unwrap();

        let ranges = [
            PageRange { start: 1, end: 2 },
            PageRange { start: 3, end: 4 },
        ];
        let outputs = split_document(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            &ranges,
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(outputs.len(), 2);
        assert_eq!(Document::load(&outputs[0]).unwrap().get_pages().len(), 2);
        assert_eq!(Document::load(&outputs[1]).unwrap().get_pages().len(), 2);
    }

    #[test]
    fn rejects_out_of_bounds_range() {
        let dir = temp_dir("unitools_split_bad");
        let input = dir.join("in.pdf");
        sample_pdf(2).save(&input).unwrap();

        let ranges = [PageRange { start: 1, end: 5 }];
        let error = split_document(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            &ranges,
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("Invalid page range"));
    }
}

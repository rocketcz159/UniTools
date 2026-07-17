//! Native PDF page extraction built on `lopdf`.
//!
//! "Extract" pulls a selection of pages into a single new PDF, in their original
//! document order. It reuses the organise engine (delete-others + reparent +
//! prune) so page resources and metadata are preserved; the only extra step is
//! turning the requested inclusive ranges into a sorted, de-duplicated keep-list.

use super::info::count_pages;
use super::organize::organize_document;
use super::split::{expand_pages, PageRange};

/// Extracts the pages covered by `ranges` from `input` into one PDF at `output`,
/// keeping their original order. Rejects an empty selection. Reports progress
/// per kept page and aborts cleanly on cancellation.
pub fn extract_pages(
    input: &str,
    output: &str,
    ranges: &[PageRange],
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    if ranges.is_empty() {
        return Err("Select at least one page to extract.".to_string());
    }

    let page_count = count_pages(input)?;
    let pages = expand_pages(ranges, page_count)?;
    organize_document(input, output, &pages, on_progress, should_cancel)
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Document, Object, Stream};

    /// Builds a PDF whose pages each carry a unique `UT_Tag` for order assertions.
    fn tagged_pdf(pages: u32) -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let mut kids = Vec::new();
        for tag in 1..=pages {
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
                "UT_Tag" => tag as i64,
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

    fn tags_in_order(doc: &Document) -> Vec<i64> {
        doc.get_pages()
            .into_values()
            .map(|page_id| {
                doc.get_object(page_id)
                    .unwrap()
                    .as_dict()
                    .unwrap()
                    .get(b"UT_Tag")
                    .and_then(|object| object.as_i64())
                    .unwrap()
            })
            .collect()
    }

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn extracts_selected_ranges_in_document_order() {
        let input = temp_path("unitools_extract_in.pdf");
        let output = temp_path("unitools_extract_out.pdf");
        tagged_pdf(5).save(&input).unwrap();

        // Ranges given out of order still yield pages in their document order.
        let ranges = [
            PageRange { start: 4, end: 5 },
            PageRange { start: 1, end: 1 },
        ];
        extract_pages(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            &ranges,
            |_, _| {},
            || false,
        )
        .unwrap();

        let extracted = Document::load(&output).unwrap();
        assert_eq!(tags_in_order(&extracted), vec![1, 4, 5]);
    }

    #[test]
    fn rejects_empty_selection() {
        let input = temp_path("unitools_extract_empty.pdf");
        tagged_pdf(2).save(&input).unwrap();
        let error = extract_pages(
            input.to_str().unwrap(),
            "out.pdf",
            &[],
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("at least one"));
    }

    #[test]
    fn rejects_out_of_range_pages() {
        let input = temp_path("unitools_extract_oob.pdf");
        tagged_pdf(3).save(&input).unwrap();
        let ranges = [PageRange { start: 2, end: 9 }];
        let error = extract_pages(
            input.to_str().unwrap(),
            "out.pdf",
            &ranges,
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("Invalid page range"));
    }
}

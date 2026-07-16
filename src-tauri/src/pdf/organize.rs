//! Native PDF page organisation built on `lopdf`.
//!
//! A single operation covers delete, extract and rearrange: the caller supplies
//! the exact ordered list of pages to keep. Omitted pages are deleted, the
//! survivors are reparented directly under the page-tree root and the root's
//! `Kids` are rewritten in the requested order. Unused objects are then pruned.

use std::collections::HashSet;

use lopdf::{Document, Object, ObjectId};

/// Resolves the top-level page-tree (`/Pages`) object id from the catalog.
fn pages_root_id(doc: &Document) -> Result<ObjectId, String> {
    let root = doc
        .trailer
        .get(b"Root")
        .and_then(Object::as_reference)
        .map_err(|_| "PDF is missing its document catalog.".to_string())?;
    let catalog = doc
        .get_object(root)
        .and_then(|object| object.as_dict())
        .map_err(|_| "PDF catalog is malformed.".to_string())?;
    catalog
        .get(b"Pages")
        .and_then(Object::as_reference)
        .map_err(|_| "PDF catalog has no page tree.".to_string())
}

/// Validates the requested page order against the real page count, rejecting
/// out-of-range numbers and duplicates.
fn validate_order(order: &[u32], page_count: u32) -> Result<HashSet<u32>, String> {
    if order.is_empty() {
        return Err("Select at least one page to keep.".to_string());
    }
    let mut seen = HashSet::with_capacity(order.len());
    for &number in order {
        if number < 1 || number > page_count {
            return Err(format!(
                "Invalid page number {number}: the document has {page_count} page(s)."
            ));
        }
        if !seen.insert(number) {
            return Err("Each page can appear only once.".to_string());
        }
    }
    Ok(seen)
}

/// Rewrites `input` keeping only the pages in `order`, in that order, and writes
/// the result to `output`. Reports progress per kept page and aborts cleanly on
/// cancellation.
pub fn organize_document(
    input: &str,
    output: &str,
    order: &[u32],
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    let mut doc =
        Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;
    let pages = doc.get_pages();
    let page_count = pages.len() as u32;
    if page_count == 0 {
        return Err("The selected PDF has no pages.".to_string());
    }

    let kept = validate_order(order, page_count)?;
    let root_id = pages_root_id(&doc)?;
    let total = order.len() as u32;

    if should_cancel() {
        return Err("Operation cancelled.".to_string());
    }
    let omitted: Vec<u32> = (1..=page_count).filter(|n| !kept.contains(n)).collect();
    doc.delete_pages(&omitted);

    let mut kids = Vec::with_capacity(order.len());
    for (index, &number) in order.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".to_string());
        }
        let page_id = pages[&number];
        if let Some(dict) = doc
            .objects
            .get_mut(&page_id)
            .and_then(|object| object.as_dict_mut().ok())
        {
            dict.set("Parent", root_id);
        }
        kids.push(Object::Reference(page_id));
        on_progress(index as u32 + 1, total);
    }

    if let Some(root) = doc
        .objects
        .get_mut(&root_id)
        .and_then(|object| object.as_dict_mut().ok())
    {
        root.set("Kids", kids);
        root.set("Count", order.len() as u32);
    }

    doc.prune_objects();
    doc.save(output)
        .map_err(|error| format!("Could not save the organised PDF: {error}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Stream};

    /// Builds a PDF whose pages each carry a unique `UT_Tag` so order and
    /// selection can be asserted after organising.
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
    fn reorders_and_drops_pages() {
        let input = temp_path("unitools_org_in.pdf");
        let output = temp_path("unitools_org_out.pdf");
        tagged_pdf(4).save(&input).unwrap();

        organize_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            &[3, 1, 4],
            |_, _| {},
            || false,
        )
        .unwrap();

        let organised = Document::load(&output).unwrap();
        assert_eq!(tags_in_order(&organised), vec![3, 1, 4]);
    }

    #[test]
    fn extracts_single_page() {
        let input = temp_path("unitools_org_extract_in.pdf");
        let output = temp_path("unitools_org_extract_out.pdf");
        tagged_pdf(3).save(&input).unwrap();

        organize_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            &[2],
            |_, _| {},
            || false,
        )
        .unwrap();

        let organised = Document::load(&output).unwrap();
        assert_eq!(tags_in_order(&organised), vec![2]);
    }

    #[test]
    fn rejects_duplicates_and_out_of_range() {
        let input = temp_path("unitools_org_bad_in.pdf");
        tagged_pdf(2).save(&input).unwrap();
        let path = input.to_str().unwrap();

        let dup = organize_document(path, "out.pdf", &[1, 1], |_, _| {}, || false).unwrap_err();
        assert!(dup.contains("only once"));

        let oob = organize_document(path, "out.pdf", &[5], |_, _| {}, || false).unwrap_err();
        assert!(oob.contains("Invalid page number"));
    }
}

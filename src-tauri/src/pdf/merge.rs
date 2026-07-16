//! Native PDF merge built on `lopdf`.
//!
//! The algorithm renumbers every input document into a single, collision-free
//! object space, then rebuilds one catalog and one page tree that references all
//! collected pages. Metadata from the first document is carried over.

use std::collections::BTreeMap;
use std::path::Path;

use lopdf::{Document, Object, ObjectId};

/// Human friendly file name for error messages (falls back to the full path).
fn file_label(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string())
}

/// Every page object plus every supporting object gathered from all inputs,
/// already renumbered so object IDs never collide across documents.
struct Collected {
    pages: BTreeMap<ObjectId, Object>,
    objects: BTreeMap<ObjectId, Object>,
    info_id: Option<ObjectId>,
}

/// Loads each input document, renumbers it and accumulates its objects.
/// Reports progress once per file and aborts cleanly on cancellation.
fn collect_inputs(
    inputs: &[String],
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Collected, String> {
    let total = inputs.len() as u32;
    let mut max_id = 1u32;
    let mut pages = BTreeMap::new();
    let mut objects = BTreeMap::new();
    let mut info_id = None;

    for (index, path) in inputs.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".to_string());
        }

        let mut doc = Document::load(path)
            .map_err(|error| format!("Could not open \"{}\": {error}", file_label(path)))?;
        doc.renumber_objects_with(max_id);
        max_id = doc.max_id + 1;

        if index == 0 {
            if let Ok(Object::Reference(id)) = doc.trailer.get(b"Info") {
                info_id = Some(*id);
            }
        }

        for page_id in doc.get_pages().into_values() {
            if let Ok(object) = doc.get_object(page_id) {
                pages.insert(page_id, object.to_owned());
            }
        }
        objects.extend(doc.objects);

        on_progress(index as u32 + 1, total);
    }

    Ok(Collected {
        pages,
        objects,
        info_id,
    })
}

/// Splits the collected objects into the first catalog and a merged page-tree
/// dictionary, inserting every unrelated object straight into `document`.
fn extract_roots(
    document: &mut Document,
    objects: BTreeMap<ObjectId, Object>,
) -> Result<((ObjectId, Object), (ObjectId, Object)), String> {
    let mut catalog: Option<(ObjectId, Object)> = None;
    let mut pages_root: Option<(ObjectId, Object)> = None;

    for (object_id, object) in objects {
        match object.type_name().unwrap_or(b"") {
            b"Catalog" => {
                let id = catalog.as_ref().map(|(id, _)| *id).unwrap_or(object_id);
                catalog = Some((id, object));
            }
            b"Pages" => {
                let Ok(dict) = object.as_dict() else { continue };
                let mut dict = dict.clone();
                if let Some((_, old)) = &pages_root {
                    if let Ok(old_dict) = old.as_dict() {
                        dict.extend(old_dict);
                    }
                }
                let id = pages_root.as_ref().map(|(id, _)| *id).unwrap_or(object_id);
                pages_root = Some((id, Object::Dictionary(dict)));
            }
            b"Page" | b"Outlines" | b"Outline" => {}
            _ => {
                document.objects.insert(object_id, object);
            }
        }
    }

    let catalog = catalog.ok_or("No PDF catalog found in the selected files.")?;
    let pages_root = pages_root.ok_or("No PDF page tree found in the selected files.")?;
    Ok((catalog, pages_root))
}

/// Reparents every collected page under the merged page tree and rebuilds the
/// `Pages` node with the full `Kids`/`Count` set.
fn attach_pages(
    document: &mut Document,
    pages_id: ObjectId,
    pages: &BTreeMap<ObjectId, Object>,
    pages_obj: Object,
) {
    for (page_id, object) in pages {
        if let Ok(dict) = object.as_dict() {
            let mut dict = dict.clone();
            dict.set("Parent", pages_id);
            document.objects.insert(*page_id, Object::Dictionary(dict));
        }
    }

    if let Ok(dict) = pages_obj.as_dict() {
        let mut dict = dict.clone();
        dict.set("Count", pages.len() as u32);
        dict.set(
            "Kids",
            pages
                .keys()
                .map(|id| Object::Reference(*id))
                .collect::<Vec<_>>(),
        );
        document.objects.insert(pages_id, Object::Dictionary(dict));
    }
}

/// Merges the given PDF files (in order) into a single document written to
/// `output`. Progress is reported per input file; the operation aborts cleanly
/// when `should_cancel` returns true. Metadata from the first file is preserved.
pub fn merge_documents(
    inputs: &[String],
    output: &str,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    if inputs.len() < 2 {
        return Err("Select at least two PDF files to merge.".to_string());
    }

    let Collected {
        pages,
        objects,
        info_id,
    } = collect_inputs(inputs, on_progress, should_cancel)?;

    let mut document = Document::with_version("1.5");
    let ((catalog_id, catalog_obj), (pages_id, pages_obj)) =
        extract_roots(&mut document, objects)?;

    attach_pages(&mut document, pages_id, &pages, pages_obj);

    if let Ok(dict) = catalog_obj.as_dict() {
        let mut dict = dict.clone();
        dict.set("Pages", pages_id);
        dict.remove(b"Outlines");
        document.objects.insert(catalog_id, Object::Dictionary(dict));
    }

    document.trailer.set("Root", catalog_id);
    if let Some(info_id) = info_id {
        document.trailer.set("Info", info_id);
    }
    document.max_id = document.objects.len() as u32;
    document.renumber_objects();
    document.adjust_zero_pages();

    document
        .save(output)
        .map_err(|error| format!("Could not save the merged PDF: {error}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Stream};

    /// Builds a minimal one-page PDF with a `Title` in its Info dictionary.
    fn sample_pdf(title: &str) -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let content = Content {
            operations: vec![Operation::new("BT", vec![]), Operation::new("ET", vec![])],
        };
        let content_id = doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "Contents" => content_id,
            "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
        });
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => vec![page_id.into()],
                "Count" => 1,
            }),
        );
        let catalog_id = doc.add_object(dictionary! {
            "Type" => "Catalog",
            "Pages" => pages_id,
        });
        doc.trailer.set("Root", catalog_id);
        let info_id = doc.add_object(dictionary! {
            "Title" => Object::string_literal(title),
        });
        doc.trailer.set("Info", info_id);
        doc
    }

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn merges_page_counts_and_preserves_first_metadata() {
        let a = temp_path("unitools_merge_a.pdf");
        let b = temp_path("unitools_merge_b.pdf");
        let out = temp_path("unitools_merge_out.pdf");
        sample_pdf("First Doc").save(&a).unwrap();
        sample_pdf("Second Doc").save(&b).unwrap();

        let inputs = vec![
            a.to_string_lossy().into_owned(),
            b.to_string_lossy().into_owned(),
        ];
        merge_documents(&inputs, out.to_str().unwrap(), |_, _| {}, || false).unwrap();

        let merged = Document::load(&out).unwrap();
        assert_eq!(merged.get_pages().len(), 2);

        let info_ref = merged.trailer.get(b"Info").unwrap().as_reference().unwrap();
        let info = merged.get_object(info_ref).unwrap().as_dict().unwrap();
        assert_eq!(info.get(b"Title").unwrap().as_str().unwrap(), b"First Doc");
    }

    #[test]
    fn rejects_single_input() {
        let error = merge_documents(&["only.pdf".to_string()], "out.pdf", |_, _| {}, || false)
            .unwrap_err();
        assert!(error.contains("at least two"));
    }

    #[test]
    fn honours_cancellation() {
        let a = temp_path("unitools_cancel_a.pdf");
        let b = temp_path("unitools_cancel_b.pdf");
        sample_pdf("A").save(&a).unwrap();
        sample_pdf("B").save(&b).unwrap();
        let inputs = vec![
            a.to_string_lossy().into_owned(),
            b.to_string_lossy().into_owned(),
        ];
        let error = merge_documents(&inputs, "out.pdf", |_, _| {}, || true).unwrap_err();
        assert!(error.contains("cancelled"));
    }
}

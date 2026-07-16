//! Native, lossless PDF optimisation built on `lopdf`.
//!
//! This performs structural optimisation only — it never rasterises or degrades
//! image quality, so output is visually identical to the input. Levels apply
//! progressively more passes (stream (re)compression, pruning unused objects,
//! dropping empty streams, id compaction). The result is guaranteed never to be
//! larger than the input: if optimisation does not help, the original bytes are
//! written instead and a zero saving is reported.

use lopdf::Document;

/// How aggressively to optimise. Higher levels do more work for potentially
/// smaller output; all levels are lossless.
#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CompressLevel {
    Low,
    Medium,
    High,
}

/// Byte sizes before and after optimisation.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressResult {
    pub input_bytes: u64,
    pub output_bytes: u64,
}

fn file_size(path: &str) -> Result<u64, String> {
    std::fs::metadata(path)
        .map(|meta| meta.len())
        .map_err(|error| format!("Could not read \"{path}\": {error}"))
}

/// Optimises `input` into `output` at the given level, returning the achieved
/// sizes. Progress advances through fixed passes and cancellation is honoured
/// between them.
pub fn compress_document(
    input: &str,
    output: &str,
    level: CompressLevel,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<CompressResult, String> {
    let input_bytes = file_size(input)?;
    let total = 5u32;

    let mut doc =
        Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;
    on_progress(1, total);

    if should_cancel() {
        return Err("Operation cancelled.".to_string());
    }
    if matches!(level, CompressLevel::Medium | CompressLevel::High) {
        // Re-flate every stream: fixes streams stored uncompressed or weakly.
        doc.decompress();
    }
    on_progress(2, total);

    doc.compress();
    on_progress(3, total);

    if should_cancel() {
        return Err("Operation cancelled.".to_string());
    }
    doc.prune_objects();
    if matches!(level, CompressLevel::Medium | CompressLevel::High) {
        doc.delete_zero_length_streams();
    }
    on_progress(4, total);

    if matches!(level, CompressLevel::High) {
        doc.renumber_objects();
    }

    doc.save(output)
        .map_err(|error| format!("Could not save the optimised PDF: {error}"))?;
    on_progress(5, total);

    let mut output_bytes = file_size(output)?;
    if output_bytes >= input_bytes {
        // Optimisation did not help; keep the original to never grow the file.
        std::fs::copy(input, output)
            .map_err(|error| format!("Could not finalise the output: {error}"))?;
        output_bytes = input_bytes;
    }

    Ok(CompressResult {
        input_bytes,
        output_bytes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::{dictionary, Object, Stream};

    /// Builds a one-page PDF whose content stream is large and highly
    /// compressible but stored uncompressed, so optimisation must shrink it.
    fn bulky_pdf() -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let content_id = doc.add_object(Stream::new(dictionary! {}, vec![b' '; 50_000]));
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
        doc
    }

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn shrinks_uncompressed_streams_and_stays_valid() {
        let input = temp_path("unitools_compress_in.pdf");
        let output = temp_path("unitools_compress_out.pdf");
        bulky_pdf().save(&input).unwrap();

        let result = compress_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            CompressLevel::High,
            |_, _| {},
            || false,
        )
        .unwrap();

        assert!(result.output_bytes < result.input_bytes);
        assert_eq!(Document::load(&output).unwrap().get_pages().len(), 1);
    }

    #[test]
    fn never_grows_the_file() {
        let input = temp_path("unitools_compress_small_in.pdf");
        let output = temp_path("unitools_compress_small_out.pdf");
        // An already-compact document should not end up larger.
        bulky_pdf().save(&input).unwrap();
        let mut doc = Document::load(&input).unwrap();
        doc.compress();
        doc.save(&input).unwrap();

        let result = compress_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            CompressLevel::Low,
            |_, _| {},
            || false,
        )
        .unwrap();

        assert!(result.output_bytes <= result.input_bytes);
    }
}

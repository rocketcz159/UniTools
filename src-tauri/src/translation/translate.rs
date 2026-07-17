//! Provider-agnostic translation orchestration.
//!
//! Splits the input into paragraph chunks so progress can be reported and long
//! documents stay within backend limits, translates each chunk through the
//! configured backend, and reassembles the result preserving blank-line
//! structure. Cancellation is checked between chunks.

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};

use super::backends;

const CANCELLED: &str = "Operation cancelled.";
/// Paragraph separator used to split and reassemble the document.
const PARAGRAPH_SEP: &str = "\n\n";

/// Backend selection and its connection settings, sent from the frontend. Which
/// fields are relevant depends on `provider`.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslateConfig {
    /// One of `ollama`, `deepl`, `libretranslate`.
    pub provider: String,
    /// Base URL for self-hosted/local backends (Ollama, LibreTranslate).
    pub endpoint: Option<String>,
    /// Model name for the Ollama backend (e.g. `llama3.1`).
    pub model: Option<String>,
    /// API key for backends that require one (DeepL, LibreTranslate).
    pub api_key: Option<String>,
    /// DeepL plan (`free` or `pro`) selecting the API host.
    pub plan: Option<String>,
}

/// The translated document plus the source language a backend detected (if any).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslateOutput {
    pub text: String,
    pub detected_source: Option<String>,
}

/// Result of translating a single chunk.
pub(crate) struct ChunkResult {
    pub text: String,
    pub detected_source: Option<String>,
}

/// Splits `text` into paragraph chunks on blank lines. Empty chunks (from runs
/// of blank lines) are kept so the original spacing can be reconstructed.
fn split_into_chunks(text: &str) -> Vec<&str> {
    text.split(PARAGRAPH_SEP).collect()
}

/// Reassembles translated chunks back into a single document.
fn join_chunks(chunks: &[String]) -> String {
    chunks.join(PARAGRAPH_SEP)
}

/// Translates `text` from `source` to `target` (a `format` hint of `plain` /
/// `html` / `markdown` lets backends preserve structure) using the configured
/// backend. Reports progress per chunk and aborts cleanly on cancellation.
pub fn translate_document(
    client: &Client,
    config: &TranslateConfig,
    text: &str,
    source: &str,
    target: &str,
    format: Option<&str>,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TranslateOutput, String> {
    let chunks = split_into_chunks(text);
    let (translated, detected_source) = translate_segments(
        client,
        config,
        &chunks,
        source,
        target,
        format,
        on_progress,
        should_cancel,
    )?;

    Ok(TranslateOutput {
        text: join_chunks(&translated),
        detected_source,
    })
}

/// Translates a list of text `segments` one by one, preserving blank segments
/// verbatim (they never hit the network) so callers can rebuild whatever
/// structure the segments came from — document paragraphs, PDF pages or blank
/// lines. Reports progress per segment, checks cancellation between them, and
/// returns the translated segments plus the first source language a backend
/// detected. This is the shared primitive behind both plain-text and
/// whole-document translation.
pub fn translate_segments(
    client: &Client,
    config: &TranslateConfig,
    segments: &[&str],
    source: &str,
    target: &str,
    format: Option<&str>,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(Vec<String>, Option<String>), String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let total = segments.len() as u32;
    on_progress(0, total);

    let mut translated: Vec<String> = Vec::with_capacity(segments.len());
    let mut detected_source: Option<String> = None;

    for (index, segment) in segments.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }
        if segment.trim().is_empty() {
            translated.push((*segment).to_string());
            on_progress(index as u32 + 1, total);
            continue;
        }

        let result = translate_chunk(client, config, segment, source, target, format)?;
        if detected_source.is_none() {
            detected_source = result.detected_source;
        }
        translated.push(result.text);
        on_progress(index as u32 + 1, total);
    }

    Ok((translated, detected_source))
}

/// Dispatches a single chunk to the configured backend.
fn translate_chunk(
    client: &Client,
    config: &TranslateConfig,
    chunk: &str,
    source: &str,
    target: &str,
    format: Option<&str>,
) -> Result<ChunkResult, String> {
    match config.provider.as_str() {
        "mymemory" => backends::mymemory_translate(client, chunk, source, target),
        "ollama" => backends::ollama_translate(client, config, chunk, source, target),
        "deepl" => backends::deepl_translate(client, config, chunk, source, target, format),
        "libretranslate" => {
            backends::libre_translate(client, config, chunk, source, target, format)
        }
        other => Err(format!("Unknown translation provider: \"{other}\".")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(provider: &str) -> TranslateConfig {
        TranslateConfig {
            provider: provider.to_string(),
            endpoint: None,
            model: None,
            api_key: None,
            plan: None,
        }
    }

    fn client() -> Client {
        Client::builder().build().unwrap()
    }

    #[test]
    fn splits_and_rejoins_paragraphs_losslessly() {
        let text = "First paragraph.\n\nSecond paragraph.\n\n\nAfter a gap.";
        let chunks = split_into_chunks(text);
        let owned: Vec<String> = chunks.iter().map(|chunk| chunk.to_string()).collect();
        assert_eq!(join_chunks(&owned), text);
    }

    #[test]
    fn cancellation_stops_before_any_request() {
        let error = translate_document(
            &client(),
            &config("ollama"),
            "hello",
            "en",
            "cs",
            None,
            |_, _| {},
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
    }

    #[test]
    fn blank_input_needs_no_backend() {
        // All-whitespace input must not hit the network — it returns empty.
        let output = translate_document(
            &client(),
            &config("nonexistent-backend"),
            "   \n\n   ",
            "en",
            "cs",
            None,
            |_, _| {},
            || false,
        )
        .unwrap();
        assert!(output.text.trim().is_empty());
    }

    #[test]
    fn unknown_provider_is_rejected() {
        let error = translate_document(
            &client(),
            &config("nope"),
            "hello",
            "en",
            "cs",
            None,
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("Unknown translation provider"));
    }

    #[test]
    fn reports_progress_for_every_chunk() {
        // Blank chunks are counted too, so a two-paragraph blank document
        // advances progress to its chunk total without any network calls.
        let mut last = 0u32;
        let mut total_seen = 0u32;
        translate_document(
            &client(),
            &config("ollama"),
            "\n\n",
            "en",
            "cs",
            None,
            |done, total| {
                last = done;
                total_seen = total;
            },
            || false,
        )
        .unwrap();
        assert_eq!(total_seen, 2);
        assert_eq!(last, 2);
    }
}

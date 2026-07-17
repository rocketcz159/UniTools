//! Provider-agnostic AI summarization orchestration.
//!
//! Long documents are split into character-bounded chunks (on paragraph
//! boundaries) so progress can be reported and each request stays within the
//! model's context window. Every chunk is summarized, then — when there is more
//! than one — a final "combine" pass merges the section summaries into a single
//! coherent summary (a map-reduce). Cancellation is checked between requests.
//!
//! Mirroring the translation engine, this module is Tauri-free (it takes
//! `on_progress` / `should_cancel` closures) so it is unit-testable without a
//! running model or network.

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};

use super::backends;

const CANCELLED: &str = "Operation cancelled.";
/// Paragraph separator used to split and reassemble the document.
const PARAGRAPH_SEP: &str = "\n\n";
/// Rough per-chunk character budget. Large enough to keep coherence, small
/// enough to stay well within a typical model context window.
const CHUNK_CHARS: usize = 8000;

/// Backend selection and its connection settings, sent from the frontend.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConfig {
    /// Currently only `openai` (any OpenAI-compatible chat completions API).
    pub provider: String,
    /// Base URL, e.g. `https://api.openai.com/v1` or `http://127.0.0.1:11434/v1`.
    pub endpoint: Option<String>,
    /// Model name, e.g. `gpt-4o-mini` or a local model served by Ollama.
    pub model: Option<String>,
    /// API key for hosted backends (omitted for local servers that need none).
    pub api_key: Option<String>,
}

/// The generated summary.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SummarizeOutput {
    pub text: String,
}

/// Human-readable language name for prompts (`cs` → `Czech`).
pub(crate) fn language_name(code: &str) -> &str {
    match code {
        "cs" => "Czech",
        "en" => "English",
        "de" => "German",
        "fr" => "French",
        "es" => "Spanish",
        other => other,
    }
}

/// Rough length guidance woven into the prompt.
fn length_guide(length: &str) -> &str {
    match length {
        "short" => "in 2-3 concise sentences",
        "long" => "in several detailed paragraphs",
        _ => "in one short paragraph",
    }
}

/// Instruction for the output language; empty/`auto` keeps the source language.
fn language_clause(language: &str) -> String {
    match language {
        "" | "auto" => "Write the summary in the same language as the source text.".to_string(),
        code => format!("Write the summary in {}.", language_name(code)),
    }
}

/// System prompt for summarizing a single chunk. When `is_section` the chunk is
/// one part of a larger document, so it is summarized without a length target
/// (the combine pass applies the final length).
fn chunk_system_prompt(length: &str, language: &str, is_section: bool) -> String {
    let lang = language_clause(language);
    if is_section {
        format!(
            "You are an expert summarizer. Summarize this section of a larger \
             document, capturing its key points and facts. {lang} Output only \
             the summary, with no preamble."
        )
    } else {
        let guide = length_guide(length);
        format!(
            "You are an expert summarizer. Summarize the user's text {guide}, \
             capturing the key points. {lang} Output only the summary, with no \
             preamble or commentary."
        )
    }
}

/// System prompt for merging section summaries into the final summary.
fn combine_system_prompt(length: &str, language: &str) -> String {
    let guide = length_guide(length);
    let lang = language_clause(language);
    format!(
        "You are an expert summarizer. The user provides ordered section \
         summaries of a single document. Combine them into one coherent \
         summary {guide}, without repetition or references to \"sections\". \
         {lang} Output only the summary."
    )
}

/// Splits `text` into chunks no larger than `max_chars`, breaking only on blank
/// lines so paragraphs stay intact. A single paragraph larger than the budget
/// is kept whole (as its own chunk).
fn split_into_chunks(text: &str, max_chars: usize) -> Vec<String> {
    let mut chunks: Vec<String> = Vec::new();
    let mut current = String::new();
    for paragraph in text.split(PARAGRAPH_SEP) {
        let separator = if current.is_empty() { 0 } else { PARAGRAPH_SEP.len() };
        if !current.is_empty() && current.len() + separator + paragraph.len() > max_chars {
            chunks.push(std::mem::take(&mut current));
        }
        if !current.is_empty() {
            current.push_str(PARAGRAPH_SEP);
        }
        current.push_str(paragraph);
    }
    if !current.is_empty() {
        chunks.push(current);
    }
    chunks
}

/// Summarizes `text` using the configured backend. Reports progress per request
/// (one per chunk, plus one for the combine pass on multi-chunk input) and
/// aborts cleanly on cancellation.
pub fn summarize_document(
    client: &Client,
    config: &AiConfig,
    text: &str,
    length: &str,
    language: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<SummarizeOutput, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("There is no text to summarize.".to_string());
    }

    let chunks = split_into_chunks(trimmed, CHUNK_CHARS);
    let is_multi = chunks.len() > 1;
    let total = chunks.len() as u32 + if is_multi { 1 } else { 0 };
    on_progress(0, total);

    let mut partials: Vec<String> = Vec::with_capacity(chunks.len());
    for (index, chunk) in chunks.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }
        let system = chunk_system_prompt(length, language, is_multi);
        let summary = summarize_chunk(client, config, &system, chunk)?;
        partials.push(summary);
        on_progress(index as u32 + 1, total);
    }

    if !is_multi {
        return Ok(SummarizeOutput {
            text: partials.into_iter().next().unwrap_or_default(),
        });
    }

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }
    let combined = partials.join(PARAGRAPH_SEP);
    let system = combine_system_prompt(length, language);
    let text = summarize_chunk(client, config, &system, &combined)?;
    on_progress(total, total);

    Ok(SummarizeOutput { text })
}

/// Dispatches a single request to the configured backend.
fn summarize_chunk(
    client: &Client,
    config: &AiConfig,
    system: &str,
    user: &str,
) -> Result<String, String> {
    match config.provider.as_str() {
        "openai" => backends::chat_completion(client, config, system, user),
        other => Err(format!("Unknown AI provider: \"{other}\".")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(provider: &str) -> AiConfig {
        AiConfig {
            provider: provider.to_string(),
            endpoint: None,
            model: None,
            api_key: None,
        }
    }

    fn client() -> Client {
        Client::builder().build().unwrap()
    }

    #[test]
    fn short_text_is_a_single_chunk() {
        let chunks = split_into_chunks("First.\n\nSecond.", 8000);
        assert_eq!(chunks, vec!["First.\n\nSecond."]);
    }

    #[test]
    fn long_text_splits_on_paragraphs_under_the_budget() {
        let text = "aaaa\n\nbbbb\n\ncccc\n\ndddd";
        let chunks = split_into_chunks(text, 10);
        assert!(chunks.len() > 1);
        assert!(chunks.iter().all(|chunk| chunk.len() <= 10));
        // Reassembling with the same separator reproduces the original.
        assert_eq!(chunks.join(PARAGRAPH_SEP), text);
    }

    #[test]
    fn oversized_paragraph_is_kept_whole() {
        let text = "this-single-paragraph-is-larger-than-the-budget";
        let chunks = split_into_chunks(text, 10);
        assert_eq!(chunks, vec![text]);
    }

    #[test]
    fn empty_input_needs_no_backend() {
        let error = summarize_document(
            &client(),
            &config("openai"),
            "   \n\n  ",
            "medium",
            "auto",
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("no text"));
    }

    #[test]
    fn cancellation_stops_before_any_request() {
        let error = summarize_document(
            &client(),
            &config("openai"),
            "Some text to summarize.",
            "short",
            "en",
            |_, _| {},
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
    }

    #[test]
    fn maps_length_guidance() {
        assert!(length_guide("short").contains("sentences"));
        assert!(length_guide("long").contains("paragraphs"));
        assert!(length_guide("medium").contains("paragraph"));
    }

    #[test]
    fn language_clause_defaults_to_source_language() {
        assert!(language_clause("auto").contains("same language"));
        assert!(language_clause("").contains("same language"));
        assert!(language_clause("cs").contains("Czech"));
    }

    #[test]
    fn maps_language_names() {
        assert_eq!(language_name("cs"), "Czech");
        assert_eq!(language_name("en"), "English");
        assert_eq!(language_name("xx"), "xx");
    }
}

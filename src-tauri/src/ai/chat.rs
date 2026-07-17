//! Chat-over-document orchestration.
//!
//! Answers a conversation grounded in an optional document. A system prompt
//! instructs the model to base its answers on the supplied document (and to say
//! when the answer isn't there), the document is inlined (truncated if very
//! large) and the running conversation is forwarded verbatim. A single request
//! per turn, so cancellation is checked before it is sent.
//!
//! Tauri-free and unit-testable, mirroring the rest of the AI engine.

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::backends;
use super::summarize::{language_name, AiConfig};
use super::util::truncate_on_char_boundary;

const CANCELLED: &str = "Operation cancelled.";
/// Upper bound on inlined document characters to stay within the context window.
const MAX_CONTEXT_CHARS: usize = 24000;

/// One turn of the conversation, sent from the frontend.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    /// `user` or `assistant` (anything else is treated as `user`).
    pub role: String,
    pub content: String,
}

/// The assistant's reply.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatOutput {
    pub text: String,
}

/// Instruction for the reply language; empty/`auto` mirrors the question.
fn language_clause(language: &str) -> String {
    match language {
        "" | "auto" => "Reply in the same language as the user's question.".to_string(),
        code => format!("Reply in {}.", language_name(code)),
    }
}

/// Truncates `text` to at most `max_chars` on a char boundary, appending a note
/// when anything was dropped.
fn truncate_context(text: &str, max_chars: usize) -> String {
    let kept = truncate_on_char_boundary(text, max_chars);
    if kept.len() == text.len() {
        return text.to_string();
    }
    format!("{kept}\n\n[... document truncated ...]")
}

/// Builds the grounding system prompt from the optional document context.
fn build_system_prompt(context: Option<&str>, language: &str) -> String {
    let lang = language_clause(language);
    match context {
        Some(document) if !document.trim().is_empty() => {
            let document = truncate_context(document.trim(), MAX_CONTEXT_CHARS);
            format!(
                "You are a helpful assistant answering questions about the \
                 document below. Base your answers only on the document; if the \
                 answer is not in it, say so clearly rather than guessing. \
                 {lang}\n\n--- DOCUMENT START ---\n{document}\n--- DOCUMENT END ---"
            )
        }
        _ => format!("You are a helpful, concise assistant. {lang}"),
    }
}

/// Answers the latest turn of `messages`, grounded in `context` when provided.
pub fn chat_over_document(
    client: &Client,
    config: &AiConfig,
    messages: &[ChatMessage],
    context: Option<&str>,
    language: &str,
    should_cancel: impl Fn() -> bool,
) -> Result<ChatOutput, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }
    if messages.iter().all(|message| message.content.trim().is_empty()) {
        return Err("There is no question to answer.".to_string());
    }

    let mut payload = vec![json!({
        "role": "system",
        "content": build_system_prompt(context, language),
    })];
    for message in messages {
        let role = if message.role == "assistant" {
            "assistant"
        } else {
            "user"
        };
        payload.push(json!({ "role": role, "content": message.content }));
    }

    let text = backends::send_chat(client, config, payload)?;
    Ok(ChatOutput { text })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> AiConfig {
        AiConfig {
            provider: "openai".to_string(),
            endpoint: None,
            model: None,
            api_key: None,
        }
    }

    fn client() -> Client {
        Client::builder().build().unwrap()
    }

    fn user(content: &str) -> ChatMessage {
        ChatMessage {
            role: "user".to_string(),
            content: content.to_string(),
        }
    }

    #[test]
    fn empty_conversation_needs_no_backend() {
        let error = chat_over_document(
            &client(),
            &config(),
            &[user("   ")],
            None,
            "auto",
            || false,
        )
        .unwrap_err();
        assert!(error.contains("no question"));
    }

    #[test]
    fn cancellation_stops_before_any_request() {
        let error = chat_over_document(
            &client(),
            &config(),
            &[user("What is this about?")],
            Some("A document."),
            "en",
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
    }

    #[test]
    fn system_prompt_inlines_the_document() {
        let prompt = build_system_prompt(Some("Secret contents."), "auto");
        assert!(prompt.contains("DOCUMENT START"));
        assert!(prompt.contains("Secret contents."));
    }

    #[test]
    fn system_prompt_without_context_is_generic() {
        let prompt = build_system_prompt(None, "auto");
        assert!(!prompt.contains("DOCUMENT START"));
        assert!(prompt.contains("helpful"));
    }

    #[test]
    fn truncates_long_context_on_a_char_boundary() {
        let text = "á".repeat(20000); // multi-byte chars
        let truncated = truncate_context(&text, 1000);
        assert!(truncated.len() <= 1000 + "\n\n[... document truncated ...]".len());
        assert!(truncated.ends_with("truncated ...]"));
    }

    #[test]
    fn language_clause_maps_codes() {
        assert!(language_clause("auto").contains("same language"));
        assert!(language_clause("cs").contains("Czech"));
    }
}

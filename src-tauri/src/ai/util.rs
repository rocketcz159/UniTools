//! Small shared helpers for the AI engine.

/// Truncates `text` to at most `max_chars` bytes, backing off to the nearest
/// lower char boundary so multi-byte characters are never split.
pub(crate) fn truncate_on_char_boundary(text: &str, max_chars: usize) -> &str {
    if text.len() <= max_chars {
        return text;
    }
    let mut end = max_chars;
    while end > 0 && !text.is_char_boundary(end) {
        end -= 1;
    }
    &text[..end]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_short_text_untouched() {
        assert_eq!(truncate_on_char_boundary("hello", 100), "hello");
    }

    #[test]
    fn truncates_on_a_char_boundary() {
        let text = "á".repeat(100); // each 'á' is 2 bytes
        let truncated = truncate_on_char_boundary(&text, 51);
        assert!(truncated.len() <= 51);
        // Result is still valid UTF-8 sliced on a boundary (no panic reaching here).
        assert!(truncated.chars().all(|c| c == 'á'));
    }
}

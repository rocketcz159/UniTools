//! Native PDF password protection (encrypt / unlock) built on `lopdf`.
//!
//! Protecting a document applies the standard PDF security handler with AES-128
//! (encryption revision V4): every string and stream is encrypted and an
//! `/Encrypt` dictionary is written to the trailer. The chosen password is used
//! as both the user password (required to open the file) and the owner password
//! (full permissions), so a single password both opens and fully controls the
//! document. Unlocking loads the encrypted file, authenticates the password,
//! decrypts every object and drops the `/Encrypt` entry before saving.
//!
//! AES-128 (V4) derives its file encryption key from the password, so — unlike
//! AES-256 (V5) — no random-number dependency is needed.

use std::collections::hash_map::DefaultHasher;
use std::collections::BTreeMap;
use std::hash::{Hash, Hasher};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use lopdf::encryption::crypt_filters::{Aes128CryptFilter, CryptFilter};
use lopdf::{Document, EncryptionState, EncryptionVersion, Object, Permissions, StringFormat};

const CANCELLED: &str = "Operation cancelled.";
/// Name of the single crypt filter both streams and strings reference.
const CRYPT_FILTER_NAME: &[u8] = b"StdCF";

/// Generates 16 pseudo-random bytes for a PDF file identifier. This value is a
/// plain file identifier (not a secret), so a fast non-cryptographic source is
/// sufficient and avoids pulling in a random-number dependency.
fn generate_file_id() -> Vec<u8> {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_nanos() as u64)
        .unwrap_or_default();
    let mut seed = nanos ^ 0x9E37_79B9_7F4A_7C15;
    let mut bytes = Vec::with_capacity(16);
    for _ in 0..2 {
        let mut hasher = DefaultHasher::new();
        seed.hash(&mut hasher);
        bytes.extend_from_slice(&hasher.finish().to_le_bytes());
        seed = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
    }
    bytes
}

/// Ensures the trailer carries a `/ID` array; the standard security handler
/// derives the file key from its first element, so encryption fails without it.
fn ensure_file_id(doc: &mut Document) {
    if doc.trailer.get(b"ID").is_ok() {
        return;
    }
    let element = Object::String(generate_file_id(), StringFormat::Hexadecimal);
    doc.trailer
        .set("ID", Object::Array(vec![element.clone(), element]));
}

/// Encrypts `doc` in place with AES-128, using `password` for both the user and
/// owner password and granting the password holder full permissions.
fn apply_encryption(doc: &mut Document, password: &str) -> Result<(), String> {
    let crypt_filter: Arc<dyn CryptFilter> = Arc::new(Aes128CryptFilter);
    let version = EncryptionVersion::V4 {
        document: &*doc,
        encrypt_metadata: true,
        crypt_filters: BTreeMap::from([(CRYPT_FILTER_NAME.to_vec(), crypt_filter)]),
        stream_filter: CRYPT_FILTER_NAME.to_vec(),
        string_filter: CRYPT_FILTER_NAME.to_vec(),
        owner_password: password,
        user_password: password,
        permissions: Permissions::all(),
    };
    let state = EncryptionState::try_from(version)
        .map_err(|error| format!("Could not prepare encryption: {error}"))?;
    doc.encrypt(&state)
        .map_err(|error| format!("Could not encrypt the PDF: {error}"))
}

/// Encrypts `input` with `password` (AES-128) and writes the protected PDF to
/// `output`. Rejects an empty password or an already-encrypted source. Reports
/// coarse progress and aborts cleanly on cancellation.
pub fn protect_document(
    input: &str,
    output: &str,
    password: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    if password.is_empty() {
        return Err("Enter a password.".to_string());
    }
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let mut doc =
        Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;
    if doc.is_encrypted() {
        return Err("This PDF is already password protected. Unlock it first.".to_string());
    }
    on_progress(1, 2);

    ensure_file_id(&mut doc);
    apply_encryption(&mut doc, password)?;

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }
    doc.save(output)
        .map_err(|error| format!("Could not save the protected PDF: {error}"))?;
    on_progress(2, 2);
    Ok(())
}

/// Removes password protection from `input` using `password` and writes the
/// unlocked PDF to `output`. Rejects a document that is not encrypted and
/// surfaces an incorrect password as a friendly error.
pub fn unlock_document(
    input: &str,
    output: &str,
    password: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let mut doc =
        Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;
    if !doc.is_encrypted() {
        return Err("This PDF is not password protected.".to_string());
    }
    on_progress(1, 2);

    doc.decrypt(password)
        .map_err(|_| "Incorrect password, or the PDF could not be unlocked.".to_string())?;

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }
    doc.save(output)
        .map_err(|error| format!("Could not save the unlocked PDF: {error}"))?;
    on_progress(2, 2);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Object, Stream};

    /// Builds a minimal, valid multi-page PDF for round-trip assertions.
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

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn protects_then_unlocks_round_trip() {
        let input = temp_path("unitools_sec_in.pdf");
        let protected = temp_path("unitools_sec_protected.pdf");
        let unlocked = temp_path("unitools_sec_unlocked.pdf");
        sample_pdf(3).save(&input).unwrap();

        protect_document(
            input.to_str().unwrap(),
            protected.to_str().unwrap(),
            "s3cret",
            |_, _| {},
            || false,
        )
        .unwrap();
        assert!(Document::load(&protected).unwrap().is_encrypted());

        unlock_document(
            protected.to_str().unwrap(),
            unlocked.to_str().unwrap(),
            "s3cret",
            |_, _| {},
            || false,
        )
        .unwrap();

        let opened = Document::load(&unlocked).unwrap();
        assert!(!opened.is_encrypted());
        assert_eq!(opened.get_pages().len(), 3);
    }

    #[test]
    fn unlock_rejects_wrong_password() {
        let input = temp_path("unitools_sec_wrong_in.pdf");
        let protected = temp_path("unitools_sec_wrong_protected.pdf");
        sample_pdf(1).save(&input).unwrap();
        protect_document(
            input.to_str().unwrap(),
            protected.to_str().unwrap(),
            "correct",
            |_, _| {},
            || false,
        )
        .unwrap();

        let error = unlock_document(
            protected.to_str().unwrap(),
            "out.pdf",
            "wrong",
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("Incorrect password"));
    }

    #[test]
    fn protect_rejects_empty_password() {
        let error = protect_document("in.pdf", "out.pdf", "", |_, _| {}, || false).unwrap_err();
        assert!(error.contains("password"));
    }

    #[test]
    fn protect_rejects_already_encrypted() {
        let input = temp_path("unitools_sec_dbl_in.pdf");
        let protected = temp_path("unitools_sec_dbl_protected.pdf");
        sample_pdf(1).save(&input).unwrap();
        protect_document(
            input.to_str().unwrap(),
            protected.to_str().unwrap(),
            "pw",
            |_, _| {},
            || false,
        )
        .unwrap();

        let error = protect_document(
            protected.to_str().unwrap(),
            "out.pdf",
            "pw2",
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("already password protected"));
    }

    #[test]
    fn unlock_rejects_unencrypted() {
        let input = temp_path("unitools_sec_plain.pdf");
        sample_pdf(1).save(&input).unwrap();
        let error = unlock_document(
            input.to_str().unwrap(),
            "out.pdf",
            "pw",
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("not password protected"));
    }
}

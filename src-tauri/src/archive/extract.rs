//! Pure archive-extraction algorithms: detect format → decompress → write.
//!
//! Format is inferred from the input file's extension. Every function is free
//! of Tauri types and takes `on_progress` / `should_cancel` closures so it can
//! be unit-tested and reused. Progress is reported per extracted entry.

use std::fs::{self, File};
use std::io::{self, Read};
use std::path::Path;

use flate2::read::GzDecoder;

/// Extracts the archive at `input` into `output_dir`, returning the paths of
/// the files written. The format is detected from the file extension
/// (`.zip`, `.7z`, `.tar`, `.tar.gz`/`.tgz`, `.gz`).
pub fn extract_archive(
    input: &str,
    output_dir: &str,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    fs::create_dir_all(output_dir)
        .map_err(|error| format!("Could not create output folder: {error}"))?;

    let lower = input.to_ascii_lowercase();
    if lower.ends_with(".tar.gz") || lower.ends_with(".tgz") {
        let total = count_tar_entries(GzDecoder::new(open(input)?))?;
        let reader = GzDecoder::new(open(input)?);
        extract_tar(reader, output_dir, total, on_progress, should_cancel)
    } else if lower.ends_with(".tar") {
        let total = count_tar_entries(open(input)?)?;
        extract_tar(open(input)?, output_dir, total, on_progress, should_cancel)
    } else if lower.ends_with(".zip") {
        extract_zip(input, output_dir, on_progress, should_cancel)
    } else if lower.ends_with(".7z") {
        extract_7z(input, output_dir, on_progress, should_cancel)
    } else if lower.ends_with(".gz") {
        extract_gzip(input, output_dir, on_progress, should_cancel)
    } else if lower.ends_with(".rar") {
        Err("RAR extraction is not supported yet.".into())
    } else {
        Err(format!("Unsupported or unknown archive type: {input}"))
    }
}

/// Opens the archive file, mapping I/O errors to friendly messages.
fn open(input: &str) -> Result<File, String> {
    File::open(input).map_err(|error| format!("Could not open {input}: {error}"))
}

/// Extracts a ZIP archive, returning the extracted file paths.
fn extract_zip(
    input: &str,
    output_dir: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    let mut archive = zip::ZipArchive::new(open(input)?)
        .map_err(|error| format!("Could not read archive: {error}"))?;

    let total = archive.len() as u32;
    let mut outputs = Vec::new();

    for index in 0..archive.len() {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }
        let mut file = archive
            .by_index(index)
            .map_err(|error| format!("Could not read entry: {error}"))?;

        // `enclosed_name` strips traversal (`..`) and drive letters, so a
        // malicious archive cannot escape the output folder.
        let relative = match file.enclosed_name() {
            Some(path) => path,
            None => continue,
        };
        let destination = Path::new(output_dir).join(relative);

        if file.is_dir() {
            fs::create_dir_all(&destination)
                .map_err(|error| format!("Could not create folder: {error}"))?;
        } else {
            if let Some(parent) = destination.parent() {
                fs::create_dir_all(parent)
                    .map_err(|error| format!("Could not create folder: {error}"))?;
            }
            let mut out = File::create(&destination)
                .map_err(|error| format!("Could not write {}: {error}", destination.display()))?;
            io::copy(&mut file, &mut out)
                .map_err(|error| format!("Could not extract {}: {error}", destination.display()))?;
            outputs.push(destination.to_string_lossy().into_owned());
        }
        on_progress(index as u32 + 1, total);
    }

    Ok(outputs)
}

/// Counts the entries in a TAR stream so extraction can report accurate totals.
fn count_tar_entries<R: Read>(reader: R) -> Result<u32, String> {
    let mut archive = tar::Archive::new(reader);
    let entries = archive
        .entries()
        .map_err(|error| format!("Could not read archive: {error}"))?;
    let mut count = 0;
    for entry in entries {
        entry.map_err(|error| format!("Could not read archive: {error}"))?;
        count += 1;
    }
    Ok(count)
}

/// Extracts a TAR stream (already decompressed) into `output_dir`.
fn extract_tar<R: Read>(
    reader: R,
    output_dir: &str,
    total: u32,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    let mut archive = tar::Archive::new(reader);
    let entries = archive
        .entries()
        .map_err(|error| format!("Could not read archive: {error}"))?;

    let mut outputs = Vec::new();
    let mut done = 0u32;

    for entry in entries {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }
        let mut entry = entry.map_err(|error| format!("Could not read entry: {error}"))?;
        let is_file = entry.header().entry_type().is_file();
        let relative = entry
            .path()
            .map_err(|error| format!("Invalid entry path: {error}"))?
            .into_owned();
        let destination = Path::new(output_dir).join(&relative);

        // `unpack_in` refuses paths that would escape `output_dir`.
        let unpacked = entry
            .unpack_in(output_dir)
            .map_err(|error| format!("Could not extract {}: {error}", relative.display()))?;

        done += 1;
        on_progress(done, total.max(1));

        if unpacked && is_file {
            outputs.push(destination.to_string_lossy().into_owned());
        }
    }

    Ok(outputs)
}

/// Decompresses a single-file gzip stream (`.gz`) into `output_dir`.
fn extract_gzip(
    input: &str,
    output_dir: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    if should_cancel() {
        return Err("Operation cancelled.".into());
    }

    // `file_stem` drops the trailing `.gz`, recovering the original file name.
    let name = Path::new(input)
        .file_stem()
        .and_then(|value| value.to_str())
        .filter(|value| !value.is_empty())
        .unwrap_or("output");
    let destination = Path::new(output_dir).join(name);

    let mut decoder = GzDecoder::new(open(input)?);
    let mut out = File::create(&destination)
        .map_err(|error| format!("Could not write {}: {error}", destination.display()))?;
    io::copy(&mut decoder, &mut out)
        .map_err(|error| format!("Could not decompress {input}: {error}"))?;

    on_progress(1, 1);
    Ok(vec![destination.to_string_lossy().into_owned()])
}

/// Extracts a 7z archive into `output_dir`, returning the extracted file paths.
///
/// The underlying crate extracts the whole archive in one call, so
/// cancellation is honoured before extraction begins rather than mid-stream.
fn extract_7z(
    input: &str,
    output_dir: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    if should_cancel() {
        return Err("Operation cancelled.".into());
    }

    let archive = sevenz_rust::Archive::open(input)
        .map_err(|error| format!("Could not read archive: {error}"))?;
    let total = (archive.files.len() as u32).max(1);

    let mut outputs = Vec::new();
    let mut done = 0u32;

    sevenz_rust::decompress_file_with_extract_fn(input, output_dir, |entry, reader, dest_path| {
        let is_dir = entry.is_directory;
        let extracted = sevenz_rust::default_entry_extract_fn(entry, reader, dest_path)?;
        done += 1;
        on_progress(done, total);
        if extracted && !is_dir {
            outputs.push(dest_path.to_string_lossy().into_owned());
        }
        Ok(extracted)
    })
    .map_err(|error| format!("Could not extract archive: {error}"))?;

    Ok(outputs)
}

#[cfg(test)]
mod tests {
    use super::super::create::create_archive;
    use super::*;
    use std::path::PathBuf;

    fn temp_dir(tag: &str) -> PathBuf {
        let unique = format!(
            "unitools_extract_{tag}_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        let dir = std::env::temp_dir().join(unique);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn round_trip(format: &str, ext: &str) {
        let dir = temp_dir(format);
        let a = dir.join("a.txt");
        let b = dir.join("b.txt");
        fs::write(&a, b"hello").unwrap();
        fs::write(&b, b"world").unwrap();
        let archive = dir.join(format!("out.{ext}"));

        create_archive(
            &[a.to_string_lossy().into(), b.to_string_lossy().into()],
            archive.to_str().unwrap(),
            format,
            None,
            |_, _| {},
            || false,
        )
        .unwrap();

        let out_dir = dir.join("extracted");
        let outputs = extract_archive(
            archive.to_str().unwrap(),
            out_dir.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(outputs.len(), 2, "format {format} should extract 2 files");
        assert_eq!(fs::read(out_dir.join("a.txt")).unwrap(), b"hello");
        assert_eq!(fs::read(out_dir.join("b.txt")).unwrap(), b"world");

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn zip_round_trip() {
        round_trip("zip", "zip");
    }

    #[test]
    fn tar_round_trip() {
        round_trip("tar", "tar");
    }

    #[test]
    fn tar_gz_round_trip() {
        round_trip("targz", "tar.gz");
    }

    #[test]
    fn seven_z_round_trip() {
        round_trip("7z", "7z");
    }

    #[test]
    fn gzip_single_file_round_trip() {
        let dir = temp_dir("gz");
        let a = dir.join("note.txt");
        fs::write(&a, b"compress me").unwrap();
        let archive = dir.join("note.txt.gz");

        create_archive(
            &[a.to_string_lossy().into()],
            archive.to_str().unwrap(),
            "gz",
            None,
            |_, _| {},
            || false,
        )
        .unwrap();

        let out_dir = dir.join("extracted");
        let outputs = extract_archive(
            archive.to_str().unwrap(),
            out_dir.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(outputs.len(), 1);
        assert_eq!(fs::read(out_dir.join("note.txt")).unwrap(), b"compress me");

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn rar_is_reported_unsupported() {
        let dir = temp_dir("rar");
        let fake = dir.join("archive.rar");
        fs::write(&fake, b"not really rar").unwrap();

        let error =
            extract_archive(fake.to_str().unwrap(), dir.to_str().unwrap(), |_, _| {}, || false)
                .unwrap_err();
        assert!(error.contains("RAR"));

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn unknown_extension_is_rejected() {
        let dir = temp_dir("unknown");
        let fake = dir.join("mystery.bin");
        fs::write(&fake, b"data").unwrap();

        let error =
            extract_archive(fake.to_str().unwrap(), dir.to_str().unwrap(), |_, _| {}, || false)
                .unwrap_err();
        assert!(error.contains("Unsupported"));

        fs::remove_dir_all(&dir).ok();
    }
}

//! Pure archive-creation algorithms: collect inputs → compress → write.
//!
//! Every function here is free of Tauri types and takes `on_progress` /
//! `should_cancel` closures so it can be unit-tested and reused. Progress is
//! reported per stored file (done/total = file index).

use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};

use flate2::write::GzEncoder;
use flate2::Compression;
use serde::Serialize;
use zip::write::SimpleFileOptions;
use zip::CompressionMethod;

use sevenz_rust::{SevenZArchiveEntry, SevenZWriter};

/// Default deflate/gzip level when the caller does not specify one.
const DEFAULT_LEVEL: u8 = 6;

/// Byte sizes and entry count reported once an archive has been written.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveResult {
    pub path: String,
    pub input_bytes: u64,
    pub output_bytes: u64,
    pub entry_count: u32,
}

/// A single file destined for the archive.
struct Entry {
    /// Absolute path on disk.
    source: PathBuf,
    /// Path stored inside the archive (relative, forward slashes).
    name: String,
}

/// Clamps a caller-supplied level to the deflate/gzip valid range (0–9).
fn clamp_level(level: Option<u8>) -> u8 {
    level.unwrap_or(DEFAULT_LEVEL).min(9)
}

/// Walks a directory recursively, collecting every file under `prefix`.
fn walk_dir(dir: &Path, prefix: &str, out: &mut Vec<Entry>) -> Result<(), String> {
    let read = fs::read_dir(dir).map_err(|error| format!("{}: {error}", dir.display()))?;
    for item in read {
        let item = item.map_err(|error| error.to_string())?;
        let path = item.path();
        let file_name = item.file_name();
        let file_name = file_name
            .to_str()
            .ok_or_else(|| "File name is not valid UTF-8.".to_string())?;
        let name = format!("{prefix}/{file_name}");
        let meta = item.metadata().map_err(|error| error.to_string())?;
        if meta.is_dir() {
            walk_dir(&path, &name, out)?;
        } else {
            out.push(Entry { source: path, name });
        }
    }
    Ok(())
}

/// Expands `inputs` (files and/or directories) into a flat list of file entries.
fn collect_entries(inputs: &[String]) -> Result<Vec<Entry>, String> {
    let mut entries = Vec::new();
    for input in inputs {
        let path = Path::new(input);
        let meta = fs::metadata(path).map_err(|error| format!("{input}: {error}"))?;
        if meta.is_dir() {
            let base = path
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or("folder");
            walk_dir(path, base, &mut entries)?;
        } else {
            let name = path
                .file_name()
                .and_then(|value| value.to_str())
                .ok_or_else(|| format!("Invalid file name: {input}"))?
                .to_string();
            entries.push(Entry {
                source: path.to_path_buf(),
                name,
            });
        }
    }
    if entries.is_empty() {
        return Err("No files were provided to archive.".into());
    }
    Ok(entries)
}

/// Creates an archive at `output` from `inputs` using `format`
/// (`zip` | `7z` | `tar` | `targz` | `gzip`). `level` (0–9) tunes deflate/gzip.
pub fn create_archive(
    inputs: &[String],
    output: &str,
    format: &str,
    level: Option<u8>,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<ArchiveResult, String> {
    let mut entries = collect_entries(inputs)?;
    // Sort for deterministic archive contents regardless of directory order.
    entries.sort_by(|a, b| a.name.cmp(&b.name));

    let total = entries.len() as u32;
    let input_bytes: u64 = entries
        .iter()
        .map(|entry| fs::metadata(&entry.source).map(|meta| meta.len()).unwrap_or(0))
        .sum();

    if let Some(parent) = Path::new(output).parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Could not create output folder: {error}"))?;
        }
    }

    on_progress(0, total);

    let result = match format.to_ascii_lowercase().as_str() {
        "zip" => write_zip(&entries, output, level, &mut on_progress, &should_cancel),
        "tar" => write_tar(&entries, output, &mut on_progress, &should_cancel),
        "targz" | "tar.gz" | "tgz" => {
            write_tar_gz(&entries, output, level, &mut on_progress, &should_cancel)
        }
        "gz" | "gzip" => write_gzip(&entries, output, level, &mut on_progress, &should_cancel),
        "7z" | "sevenz" => write_7z(&entries, output, &mut on_progress, &should_cancel),
        other => return Err(format!("Unsupported archive format: {other}")),
    };

    if let Err(error) = result {
        // Never leave a half-written archive behind on failure/cancellation.
        let _ = fs::remove_file(output);
        return Err(error);
    }

    let output_bytes = fs::metadata(output).map(|meta| meta.len()).unwrap_or(0);
    Ok(ArchiveResult {
        path: output.to_string(),
        input_bytes,
        output_bytes,
        entry_count: total,
    })
}

/// Writes the entries into a ZIP archive with deflate compression.
fn write_zip(
    entries: &[Entry],
    output: &str,
    level: Option<u8>,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    let file = File::create(output).map_err(|error| format!("Could not create archive: {error}"))?;
    let mut zip = zip::ZipWriter::new(file);
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .compression_level(Some(i64::from(clamp_level(level))))
        .unix_permissions(0o644);

    let total = entries.len() as u32;
    for (index, entry) in entries.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }
        zip.start_file(entry.name.clone(), options)
            .map_err(|error| format!("Could not add {}: {error}", entry.name))?;
        let mut source = File::open(&entry.source)
            .map_err(|error| format!("Could not read {}: {error}", entry.source.display()))?;
        io::copy(&mut source, &mut zip)
            .map_err(|error| format!("Could not write {}: {error}", entry.name))?;
        on_progress(index as u32 + 1, total);
    }

    zip.finish()
        .map_err(|error| format!("Could not finalise archive: {error}"))?;
    Ok(())
}

/// Appends `entries` into a TAR builder wrapping `writer`.
fn append_tar<W: io::Write>(
    builder: &mut tar::Builder<W>,
    entries: &[Entry],
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    let total = entries.len() as u32;
    for (index, entry) in entries.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }
        builder
            .append_path_with_name(&entry.source, &entry.name)
            .map_err(|error| format!("Could not add {}: {error}", entry.name))?;
        on_progress(index as u32 + 1, total);
    }
    Ok(())
}

/// Writes the entries into an uncompressed TAR archive.
fn write_tar(
    entries: &[Entry],
    output: &str,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    let file = File::create(output).map_err(|error| format!("Could not create archive: {error}"))?;
    let mut builder = tar::Builder::new(file);
    append_tar(&mut builder, entries, on_progress, should_cancel)?;
    builder
        .finish()
        .map_err(|error| format!("Could not finalise archive: {error}"))?;
    Ok(())
}

/// Writes the entries into a gzip-compressed TAR (`.tar.gz`) archive.
fn write_tar_gz(
    entries: &[Entry],
    output: &str,
    level: Option<u8>,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    let file = File::create(output).map_err(|error| format!("Could not create archive: {error}"))?;
    let encoder = GzEncoder::new(file, Compression::new(u32::from(clamp_level(level))));
    let mut builder = tar::Builder::new(encoder);
    append_tar(&mut builder, entries, on_progress, should_cancel)?;
    let encoder = builder
        .into_inner()
        .map_err(|error| format!("Could not finalise archive: {error}"))?;
    encoder
        .finish()
        .map_err(|error| format!("Could not finalise archive: {error}"))?;
    Ok(())
}

/// Compresses a single file into a raw gzip (`.gz`) stream.
fn write_gzip(
    entries: &[Entry],
    output: &str,
    level: Option<u8>,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    if entries.len() != 1 {
        return Err("GZIP compresses a single file. Use TAR.GZ for multiple files.".into());
    }
    if should_cancel() {
        return Err("Operation cancelled.".into());
    }
    let entry = &entries[0];
    let file = File::create(output).map_err(|error| format!("Could not create archive: {error}"))?;
    let mut encoder = GzEncoder::new(file, Compression::new(u32::from(clamp_level(level))));
    let mut source = File::open(&entry.source)
        .map_err(|error| format!("Could not read {}: {error}", entry.source.display()))?;
    io::copy(&mut source, &mut encoder)
        .map_err(|error| format!("Could not compress {}: {error}", entry.name))?;
    encoder
        .finish()
        .map_err(|error| format!("Could not finalise archive: {error}"))?;
    on_progress(1, 1);
    Ok(())
}

/// Writes the entries into a 7z archive (LZMA2).
fn write_7z(
    entries: &[Entry],
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<(), String> {
    let mut writer =
        SevenZWriter::create(output).map_err(|error| format!("Could not create archive: {error}"))?;

    let total = entries.len() as u32;
    for (index, entry) in entries.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".into());
        }
        let source = File::open(&entry.source)
            .map_err(|error| format!("Could not read {}: {error}", entry.source.display()))?;
        let archive_entry = SevenZArchiveEntry::from_path(&entry.source, entry.name.clone());
        writer
            .push_archive_entry(archive_entry, Some(source))
            .map_err(|error| format!("Could not add {}: {error}", entry.name))?;
        on_progress(index as u32 + 1, total);
    }

    writer
        .finish()
        .map_err(|error| format!("Could not finalise archive: {error}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Creates a unique temporary directory for a test and returns its path.
    fn temp_dir(tag: &str) -> PathBuf {
        let unique = format!(
            "unitools_archive_{tag}_{}_{}",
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

    fn write_file(path: &Path, contents: &[u8]) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        fs::write(path, contents).unwrap();
    }

    #[test]
    fn zip_stores_every_input_file() {
        let dir = temp_dir("zip");
        let a = dir.join("a.txt");
        let b = dir.join("b.txt");
        write_file(&a, b"hello");
        write_file(&b, b"world");
        let output = dir.join("out.zip");

        let result = create_archive(
            &[a.to_string_lossy().into(), b.to_string_lossy().into()],
            output.to_str().unwrap(),
            "zip",
            None,
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.entry_count, 2);
        assert!(result.output_bytes > 0);

        let file = File::open(&output).unwrap();
        let archive = zip::ZipArchive::new(file).unwrap();
        assert_eq!(archive.len(), 2);

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn directory_inputs_are_walked_recursively() {
        let dir = temp_dir("walk");
        let nested = dir.join("data").join("sub");
        write_file(&nested.join("deep.txt"), b"deep");
        write_file(&dir.join("data").join("top.txt"), b"top");
        let output = dir.join("out.zip");

        let result = create_archive(
            &[dir.join("data").to_string_lossy().into()],
            output.to_str().unwrap(),
            "zip",
            None,
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.entry_count, 2);

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn gzip_rejects_multiple_files() {
        let dir = temp_dir("gz_multi");
        let a = dir.join("a.txt");
        let b = dir.join("b.txt");
        write_file(&a, b"a");
        write_file(&b, b"b");
        let output = dir.join("out.gz");

        let error = create_archive(
            &[a.to_string_lossy().into(), b.to_string_lossy().into()],
            output.to_str().unwrap(),
            "gz",
            None,
            |_, _| {},
            || false,
        )
        .unwrap_err();

        assert!(error.contains("single file"));
        assert!(!output.exists());

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn cancellation_removes_partial_output() {
        let dir = temp_dir("cancel");
        let a = dir.join("a.txt");
        write_file(&a, b"hello");
        let output = dir.join("out.zip");

        let error = create_archive(
            &[a.to_string_lossy().into()],
            output.to_str().unwrap(),
            "zip",
            None,
            |_, _| {},
            || true,
        )
        .unwrap_err();

        assert!(error.contains("cancelled"));
        assert!(!output.exists());

        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn unsupported_format_is_rejected() {
        let dir = temp_dir("bad");
        let a = dir.join("a.txt");
        write_file(&a, b"hello");

        let error = create_archive(
            &[a.to_string_lossy().into()],
            dir.join("out.bin").to_str().unwrap(),
            "rar",
            None,
            |_, _| {},
            || false,
        )
        .unwrap_err();

        assert!(error.contains("Unsupported"));

        fs::remove_dir_all(&dir).ok();
    }
}

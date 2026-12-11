use std::fs::File;
use std::io::{BufReader, Read};
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use zip::ZipArchive;

use crate::error::{AppError, AppResult};

#[derive(Debug, Default)]
pub struct EpubMetadata {
    pub title: Option<String>,
    pub author: Option<String>,
    pub language: Option<String>,
    pub description: Option<String>,
    pub cover_bytes: Option<Vec<u8>>,
    pub cover_ext: Option<String>,
}

pub fn compute_sha256(path: &Path) -> AppResult<String> {
    let file = File::open(path)?;
    let mut reader = BufReader::new(file);
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let digest = hasher.finalize();
    Ok(digest.iter().map(|b| format!("{:02x}", b)).collect())
}

pub fn collect_epub_files(paths: &[PathBuf]) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for path in paths {
        collect_recursive(path, &mut out);
    }
    out
}

fn collect_recursive(path: &Path, out: &mut Vec<PathBuf>) {
    if path.is_file() {
        if is_epub(path) {
            out.push(path.to_path_buf());
        }
    } else if path.is_dir() {
        if let Ok(entries) = std::fs::read_dir(path) {
            for entry in entries.flatten() {
                collect_recursive(&entry.path(), out);
            }
        }
    }
}

fn is_epub(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("epub"))
        .unwrap_or(false)
}

pub fn parse_epub(path: &Path) -> AppResult<EpubMetadata> {
    let file = File::open(path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| AppError::InvalidInput(format!("Invalid EPUB archive: {e}")))?;

    let container_xml = read_zip_string(&mut archive, "META-INF/container.xml")
        .ok_or_else(|| AppError::InvalidInput("Missing META-INF/container.xml".into()))?;

    let container_doc = roxmltree::Document::parse(&container_xml)
        .map_err(|e| AppError::InvalidInput(format!("Invalid container.xml: {e}")))?;

    let opf_path = container_doc
        .descendants()
        .find(|n| n.tag_name().name() == "rootfile")
        .and_then(|n| n.attribute("full-path"))
        .ok_or_else(|| AppError::InvalidInput("Missing rootfile in container.xml".into()))?
        .to_string();

    let opf_xml = read_zip_string(&mut archive, &opf_path)
        .ok_or_else(|| AppError::InvalidInput(format!("Missing OPF file: {opf_path}")))?;

    let opf_doc = roxmltree::Document::parse(&opf_xml)
        .map_err(|e| AppError::InvalidInput(format!("Invalid OPF XML: {e}")))?;

    let mut meta = EpubMetadata::default();
    let mut creators: Vec<String> = Vec::new();
    let mut cover_id: Option<String> = None;

    if let Some(metadata_node) = opf_doc
        .descendants()
        .find(|n| n.tag_name().name() == "metadata")
    {
        for child in metadata_node.children().filter(|n| n.is_element()) {
            let name = child.tag_name().name();
            match name {
                "title" if meta.title.is_none() => {
                    if let Some(text) = clean_text(child.text()) {
                        meta.title = Some(text);
                    }
                }
                "creator" => {
                    if let Some(text) = clean_text(child.text()) {
                        creators.push(text);
                    }
                }
                "language" if meta.language.is_none() => {
                    if let Some(text) = clean_text(child.text()) {
                        meta.language = Some(text);
                    }
                }
                "description" if meta.description.is_none() => {
                    if let Some(text) = clean_text(child.text()) {
                        meta.description = Some(text);
                    }
                }
                "meta" => {
                    if child.attribute("name") == Some("cover") {
                        if let Some(content) = child.attribute("content") {
                            cover_id = Some(content.to_string());
                        }
                    }
                }
                _ => {}
            }
        }
    }

    if !creators.is_empty() {
        meta.author = Some(creators.join(", "));
    }

    if let Some(manifest_node) = opf_doc
        .descendants()
        .find(|n| n.tag_name().name() == "manifest")
    {
        let items: Vec<_> = manifest_node
            .children()
            .filter(|n| n.is_element() && n.tag_name().name() == "item")
            .collect();

        // 1. EPUB 3: properties="cover-image"
        let cover_item = items
            .iter()
            .find(|item| {
                item.attribute("properties")
                    .map(|p| p.split_whitespace().any(|tok| tok == "cover-image"))
                    .unwrap_or(false)
            })
            // 2. EPUB 2: <meta name="cover" content="id"/>
            .or_else(|| {
                cover_id.as_deref().and_then(|cid| {
                    items.iter().find(|item| item.attribute("id") == Some(cid))
                })
            })
            // 3. Fallback: image item with "cover" in id or href
            .or_else(|| {
                items.iter().find(|item| {
                    let is_img = item
                        .attribute("media-type")
                        .map(|m| m.starts_with("image/"))
                        .unwrap_or(false);
                    let looks_cover = item
                        .attribute("id")
                        .map(|id| id.to_ascii_lowercase().contains("cover"))
                        .unwrap_or(false)
                        || item
                            .attribute("href")
                            .map(|h| h.to_ascii_lowercase().contains("cover"))
                            .unwrap_or(false);
                    is_img && looks_cover
                })
            });

        if let Some(item) = cover_item {
            if let Some(href) = item.attribute("href") {
                let opf_dir = opf_path
                    .rsplit_once('/')
                    .map(|(dir, _)| dir)
                    .unwrap_or("");
                let resolved = resolve_zip_path(opf_dir, &percent_decode(href));
                if let Some(bytes) = read_zip_bytes(&mut archive, &resolved) {
                    let ext = infer_image_ext(item.attribute("media-type"), &resolved);
                    meta.cover_bytes = Some(bytes);
                    meta.cover_ext = Some(ext);
                }
            }
        }
    }

    if meta.title.is_none() {
        meta.title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .map(|s| s.to_string());
    }

    Ok(meta)
}

fn clean_text(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn read_zip_string(archive: &mut ZipArchive<File>, name: &str) -> Option<String> {
    let mut entry = archive.by_name(name).ok()?;
    let mut content = String::new();
    entry.read_to_string(&mut content).ok()?;
    Some(content)
}

fn read_zip_bytes(archive: &mut ZipArchive<File>, name: &str) -> Option<Vec<u8>> {
    let mut entry = archive.by_name(name).ok()?;
    let mut bytes = Vec::new();
    entry.read_to_end(&mut bytes).ok()?;
    Some(bytes)
}

fn resolve_zip_path(base_dir: &str, rel: &str) -> String {
    let combined = if base_dir.is_empty() || rel.starts_with('/') {
        rel.trim_start_matches('/').to_string()
    } else {
        format!("{base_dir}/{rel}")
    };

    let mut stack: Vec<&str> = Vec::new();
    for part in combined.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                stack.pop();
            }
            p => stack.push(p),
        }
    }
    stack.join("/")
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((hi << 4) | lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

fn infer_image_ext(media_type: Option<&str>, path: &str) -> String {
    match media_type {
        Some("image/jpeg") | Some("image/jpg") => "jpg".into(),
        Some("image/png") => "png".into(),
        Some("image/webp") => "webp".into(),
        Some("image/gif") => "gif".into(),
        Some("image/svg+xml") => "svg".into(),
        _ => Path::new(path)
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_else(|| "jpg".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::write::SimpleFileOptions;
    use zip::ZipWriter;

    #[test]
    fn parses_minimal_epub_metadata_and_cover() {
        let tmp_dir = std::env::temp_dir().join(format!("esach_test_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&tmp_dir).unwrap();
        let epub_path = tmp_dir.join("sample.epub");

        {
            let file = File::create(&epub_path).unwrap();
            let mut zip = ZipWriter::new(file);
            let opts = SimpleFileOptions::default();

            zip.start_file("META-INF/container.xml", opts).unwrap();
            zip.write_all(
                br#"<?xml version="1.0"?>
                <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
                  <rootfiles>
                    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
                  </rootfiles>
                </container>"#,
            )
            .unwrap();

            zip.start_file("OEBPS/content.opf", opts).unwrap();
            zip.write_all(
                r#"<?xml version="1.0"?>
                <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
                  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
                    <dc:title>Lập Trình Rust</dc:title>
                    <dc:creator>Nguyễn Văn A</dc:creator>
                    <dc:language>vi</dc:language>
                  </metadata>
                  <manifest>
                    <item id="cover" href="images/cover.png" media-type="image/png" properties="cover-image"/>
                  </manifest>
                </package>"#
                    .as_bytes(),
            )
            .unwrap();

            zip.start_file("OEBPS/images/cover.png", opts).unwrap();
            zip.write_all(b"\x89PNG\r\n\x1a\nfake").unwrap();
            zip.finish().unwrap();
        }

        let meta = parse_epub(&epub_path).unwrap();
        assert_eq!(meta.title.as_deref(), Some("Lập Trình Rust"));
        assert_eq!(meta.author.as_deref(), Some("Nguyễn Văn A"));
        assert_eq!(meta.language.as_deref(), Some("vi"));
        assert_eq!(meta.cover_ext.as_deref(), Some("png"));
        assert_eq!(meta.cover_bytes.as_deref(), Some(&b"\x89PNG\r\n\x1a\nfake"[..]));

        let hash = compute_sha256(&epub_path).unwrap();
        assert_eq!(hash.len(), 64);

        let _ = std::fs::remove_dir_all(&tmp_dir);
    }
}

//! Quản lý kho nội bộ `pdf_vault/` và cache thumbnail `pdf_thumbs/`.

use std::{
    fs, io,
    path::{Path, PathBuf},
};

/// Đường dẫn file trong kho: `<vault>/<sha256>.pdf`.
pub fn vault_path(vault_dir: &Path, hash: &str) -> PathBuf {
    vault_dir.join(format!("{hash}.pdf"))
}

/// Đường dẫn thumbnail: `<thumbs>/<sha256>.webp`.
pub fn thumb_path(thumbs_dir: &Path, hash: &str) -> PathBuf {
    thumbs_dir.join(format!("{hash}.webp"))
}

/// Copy `src` vào kho dưới tên `<hash>.pdf`.
///
/// Ghi ra `.tmp` rồi `rename` nguyên tử: mất điện/crash giữa chừng không để lại
/// file PDF dở dang với tên hợp lệ. Nếu file cùng hash đã có thì bỏ qua copy.
pub fn import_to_vault(src: &Path, vault_dir: &Path, hash: &str) -> io::Result<PathBuf> {
    let dest = vault_path(vault_dir, hash);
    if dest.exists() {
        return Ok(dest);
    }
    let tmp = vault_dir.join(format!("{hash}.pdf.tmp"));
    fs::copy(src, &tmp)?;
    if let Err(e) = fs::rename(&tmp, &dest) {
        let _ = fs::remove_file(&tmp);
        return Err(e);
    }
    Ok(dest)
}

/// Ghi ảnh thumbnail vào `<thumbs>/<hash>.webp` theo kiểu nguyên tử (`.tmp` -> `rename`).
pub fn save_thumbnail(thumbs_dir: &Path, hash: &str, bytes: &[u8]) -> io::Result<PathBuf> {
    let dest = thumb_path(thumbs_dir, hash);
    let tmp = thumbs_dir.join(format!("{hash}.webp.tmp"));
    fs::write(&tmp, bytes)?;
    if let Err(e) = fs::rename(&tmp, &dest) {
        let _ = fs::remove_file(&tmp);
        return Err(e);
    }
    Ok(dest)
}

/// Gom toàn bộ file `.pdf` từ danh sách đường dẫn (hỗ trợ duyệt đệ quy thư mục khi kéo thả).
pub fn collect_pdf_files(paths: &[PathBuf]) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for p in paths {
        collect_recursive(p, &mut out);
    }
    out
}

fn collect_recursive(path: &Path, out: &mut Vec<PathBuf>) {
    if path.is_file() {
        let is_pdf = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("pdf"))
            .unwrap_or(false);
        if is_pdf {
            out.push(path.to_path_buf());
        }
    } else if path.is_dir() {
        if let Ok(entries) = fs::read_dir(path) {
            let mut children: Vec<PathBuf> = entries.flatten().map(|e| e.path()).collect();
            children.sort();
            for child in children {
                collect_recursive(&child, out);
            }
        }
    }
}

/// Dọn các file `.tmp` còn sót lại sau một lần crash. Gọi khi khởi động.
pub fn cleanup_tmp(dir: &Path) {
    if let Ok(rd) = fs::read_dir(dir) {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.extension().and_then(|e| e.to_str()) == Some("tmp") {
                let _ = fs::remove_file(p);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collects_pdfs_recursively_and_ignores_other_files() {
        let root = std::env::temp_dir().join(format!("esach_collect_{}", std::process::id()));
        let sub = root.join("nested");
        fs::create_dir_all(&sub).unwrap();
        let a = root.join("a.pdf");
        let b = sub.join("B.PDF");
        let c = sub.join("notes.txt");
        fs::write(&a, b"%PDF-1.4").unwrap();
        fs::write(&b, b"%PDF-1.4").unwrap();
        fs::write(&c, b"hello").unwrap();

        let found = collect_pdf_files(&[root.clone()]);
        assert_eq!(found, vec![a, b]);
        let _ = fs::remove_dir_all(&root);
    }
}

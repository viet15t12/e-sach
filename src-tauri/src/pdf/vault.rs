//! Quản lý kho nội bộ `pdf_vault/` và cache thumbnail `pdf_thumbs/`.

use std::{
    fs, io,
    path::{Path, PathBuf},
};

/// Đường dẫn file trong kho: `<vault>/<sha256>.pdf`.
pub fn vault_path(vault_dir: &Path, hash: &str) -> PathBuf {
    vault_dir.join(format!("{hash}.pdf"))
}

/// Đường dẫn thumbnail: `<thumbs>/<sha256>.webp` (P1 sẽ sinh ảnh).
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

/// Dọn các file `.tmp` còn sót lại sau một lần crash. Gọi khi khởi động.
pub fn cleanup_tmp(vault_dir: &Path) {
    if let Ok(rd) = fs::read_dir(vault_dir) {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.extension().and_then(|e| e.to_str()) == Some("tmp") {
                let _ = fs::remove_file(p);
            }
        }
    }
}

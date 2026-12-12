//! SHA-256 streaming + đọc metadata PDF (title / author / số trang).

use sha2::{Digest, Sha256};
use std::{
    fs::File,
    io::{self, Read},
    path::Path,
};

#[derive(Debug, Clone)]
pub struct PdfMeta {
    pub hash: String,
    pub file_size: u64,
    pub title: Option<String>,
    pub author: Option<String>,
    pub page_count: u32,
}

/// Tính SHA-256 theo từng khối 1 MiB, không nạp cả file vào RAM.
pub fn sha256_file(path: &Path) -> io::Result<(String, u64)> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 1024 * 1024];
    let mut total = 0u64;
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        total += n as u64;
    }
    Ok((hex(&hasher.finalize()), total))
}

fn hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push(HEX[(b >> 4) as usize] as char);
        s.push(HEX[(b & 0x0f) as usize] as char);
    }
    s
}

/// Đọc metadata nhẹ bằng `lopdf::Document::load_metadata` (không parse toàn bộ
/// nội dung trang). Nếu PDF hỏng/mã hoá, trả về giá trị rỗng thay vì lỗi để
/// import vẫn thành công — pdf.js sẽ báo lỗi cụ thể khi mở.
pub fn read_pdf_meta(path: &Path) -> io::Result<PdfMeta> {
    let (hash, file_size) = sha256_file(path)?;
    let (title, author, page_count) = match lopdf::Document::load_metadata(path) {
        Ok(m) => (clean(m.title), clean(m.author), m.page_count),
        Err(_) => (None, None, 0),
    };
    Ok(PdfMeta { hash, file_size, title, author, page_count })
}

fn clean(s: Option<String>) -> Option<String> {
    s.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn sha256_known_vector() {
        let dir = std::env::temp_dir().join("esach_sha_test");
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("abc.bin");
        std::fs::File::create(&p).unwrap().write_all(b"abc").unwrap();
        let (h, n) = sha256_file(&p).unwrap();
        assert_eq!(n, 3);
        assert_eq!(h, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}

//! Lõi phục vụ file PDF theo HTTP Range — không phụ thuộc Tauri nên test được.
//!
//! `protocol.rs` chỉ chuyển `Served` thành `http::Response`.

use super::range::{parse_range, RangeError, MAX_CHUNK};
use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::Path,
};

pub struct Served {
    pub status: u16,
    pub headers: Vec<(&'static str, String)>,
    pub body: Vec<u8>,
}

fn cors() -> Vec<(&'static str, String)> {
    vec![
        ("Access-Control-Allow-Origin", "*".into()),
        ("Access-Control-Allow-Headers", "Range".into()),
        ("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS".into()),
        // Worker của pdf.js đọc các header này; phải được expose tường minh.
        (
            "Access-Control-Expose-Headers",
            "Content-Range, Content-Length, Accept-Ranges".into(),
        ),
    ]
}

fn plain(status: u16, msg: &str) -> Served {
    let mut headers = cors();
    headers.push(("Content-Type", "text/plain; charset=utf-8".into()));
    Served { status, headers, body: msg.as_bytes().to_vec() }
}

/// Phục vụ `path` cho `method` (GET/HEAD/OPTIONS) với header `Range` tuỳ chọn.
pub fn serve_file(path: &Path, method: &str, range: Option<&str>) -> Served {
    if method.eq_ignore_ascii_case("OPTIONS") {
        return Served { status: 204, headers: cors(), body: Vec::new() };
    }
    let is_head = method.eq_ignore_ascii_case("HEAD");
    if !is_head && !method.eq_ignore_ascii_case("GET") {
        return plain(405, "method not allowed");
    }

    let mut file = match File::open(path) {
        Ok(f) => f,
        Err(_) => return plain(404, "file not found"),
    };
    let total = match file.metadata() {
        Ok(m) => m.len(),
        Err(_) => return plain(500, "cannot stat file"),
    };

    let mut headers = cors();
    headers.push(("Content-Type", "application/pdf".into()));
    headers.push(("Accept-Ranges", "bytes".into()));
    // Hash trong tên file vault bất biến; chế độ link có thể đổi -> luôn revalidate.
    headers.push(("Cache-Control", "no-cache".into()));

    let parsed = match range {
        Some(h) => match parse_range(h, total) {
            Ok(r) => Some(r.clamp_len(MAX_CHUNK)),
            Err(RangeError::Unsatisfiable) => {
                headers.push(("Content-Range", format!("bytes */{total}")));
                headers.push(("Content-Length", "0".into()));
                return Served { status: 416, headers, body: Vec::new() };
            }
            // Range sai cú pháp: theo RFC 9110 bỏ qua header và trả toàn bộ.
            Err(RangeError::Malformed) => None,
        },
        None => None,
    };

    match parsed {
        Some(r) => {
            headers.push(("Content-Range", format!("bytes {}-{}/{}", r.start, r.end, total)));
            headers.push(("Content-Length", r.len().to_string()));
            if is_head {
                return Served { status: 206, headers, body: Vec::new() };
            }
            let mut body = Vec::with_capacity(r.len() as usize);
            if file.seek(SeekFrom::Start(r.start)).is_err()
                || file.take(r.len()).read_to_end(&mut body).is_err()
            {
                return plain(500, "read error");
            }
            Served { status: 206, headers, body }
        }
        None => {
            // Không có Range hợp lệ: chỉ trả toàn bộ khi file nhỏ; file lớn trả
            // 200 kèm Accept-Ranges và nội dung rỗng sẽ làm pdf.js lỗi, nên
            // với file lớn ta vẫn trả 206 cho đoạn đầu để client xin tiếp.
            if total > MAX_CHUNK {
                let r = super::range::ByteRange { start: 0, end: MAX_CHUNK - 1 };
                headers.push(("Content-Range", format!("bytes 0-{}/{}", r.end, total)));
                headers.push(("Content-Length", r.len().to_string()));
                if is_head {
                    return Served { status: 206, headers, body: Vec::new() };
                }
                let mut body = Vec::with_capacity(r.len() as usize);
                if file.take(r.len()).read_to_end(&mut body).is_err() {
                    return plain(500, "read error");
                }
                return Served { status: 206, headers, body };
            }
            headers.push(("Content-Length", total.to_string()));
            if is_head {
                return Served { status: 200, headers, body: Vec::new() };
            }
            let mut body = Vec::with_capacity(total as usize);
            if file.read_to_end(&mut body).is_err() {
                return plain(500, "read error");
            }
            Served { status: 200, headers, body }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn sample(len: usize) -> std::path::PathBuf {
        use std::sync::atomic::{AtomicUsize, Ordering};
        static SEQ: AtomicUsize = AtomicUsize::new(0);
        let dir = std::env::temp_dir().join("esach_serve_test");
        std::fs::create_dir_all(&dir).unwrap();
        let id = SEQ.fetch_add(1, Ordering::Relaxed);
        let p = dir.join(format!("sample_{}_{}_{len}.bin", std::process::id(), id));
        let data: Vec<u8> = (0..len).map(|i| (i % 251) as u8).collect();
        std::fs::File::create(&p).unwrap().write_all(&data).unwrap();
        p
    }

    fn header<'a>(s: &'a Served, name: &str) -> Option<&'a str> {
        s.headers.iter().find(|(k, _)| k.eq_ignore_ascii_case(name)).map(|(_, v)| v.as_str())
    }

    #[test]
    fn partial_content_head_of_file() {
        let p = sample(10_000);
        let r = serve_file(&p, "GET", Some("bytes=0-99"));
        assert_eq!(r.status, 206);
        assert_eq!(r.body.len(), 100);
        assert_eq!(header(&r, "Content-Range"), Some("bytes 0-99/10000"));
        assert_eq!(header(&r, "Content-Length"), Some("100"));
        assert_eq!(header(&r, "Accept-Ranges"), Some("bytes"));
        assert_eq!(r.body[0], 0);
        assert_eq!(r.body[99], 99);
    }

    #[test]
    fn suffix_range_returns_tail_bytes() {
        let p = sample(10_000);
        let r = serve_file(&p, "GET", Some("bytes=-16"));
        assert_eq!(r.status, 206);
        assert_eq!(r.body.len(), 16);
        assert_eq!(header(&r, "Content-Range"), Some("bytes 9984-9999/10000"));
        assert_eq!(r.body[0], (9984 % 251) as u8);
    }

    #[test]
    fn unsatisfiable_gives_416() {
        let p = sample(100);
        let r = serve_file(&p, "GET", Some("bytes=500-"));
        assert_eq!(r.status, 416);
        assert_eq!(header(&r, "Content-Range"), Some("bytes */100"));
    }

    #[test]
    fn no_range_small_file_is_200() {
        let p = sample(100);
        let r = serve_file(&p, "GET", None);
        assert_eq!(r.status, 200);
        assert_eq!(r.body.len(), 100);
    }

    #[test]
    fn open_ended_range_on_big_file_is_capped() {
        let p = sample(MAX_CHUNK as usize + 5000);
        let r = serve_file(&p, "GET", Some("bytes=0-"));
        assert_eq!(r.status, 206);
        assert_eq!(r.body.len() as u64, MAX_CHUNK);
    }

    #[test]
    fn head_has_headers_no_body() {
        let p = sample(100);
        let r = serve_file(&p, "HEAD", Some("bytes=0-9"));
        assert_eq!(r.status, 206);
        assert!(r.body.is_empty());
        assert_eq!(header(&r, "Content-Length"), Some("10"));
    }

    #[test]
    fn options_preflight_and_cors() {
        let p = sample(100);
        let r = serve_file(&p, "OPTIONS", None);
        assert_eq!(r.status, 204);
        assert_eq!(header(&r, "Access-Control-Allow-Origin"), Some("*"));
    }

    #[test]
    fn missing_file_404_and_bad_method_405() {
        let missing = std::path::Path::new("/nonexistent/file.pdf");
        assert_eq!(serve_file(missing, "GET", None).status, 404);
        let p = sample(10);
        assert_eq!(serve_file(&p, "POST", None).status, 405);
    }
}

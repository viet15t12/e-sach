//! Custom URI protocol `esach-pdf://` — nối lõi `serve.rs` vào Tauri.
//!
//! URL phía frontend (xem `convertFileSrc` trong `pdfApi.ts`):
//! - Tài liệu PDF: `doc/<id>` -> phục vụ theo HTTP Range 206
//! - Ảnh thumbnail: `thumb/<id>` -> phục vụ ảnh đã cache trong `pdf_thumbs/`

use super::{serve::serve_file, PdfState};
use tauri::{
    http::{header::RANGE, Request, Response},
    Manager, Runtime, UriSchemeContext, UriSchemeResponder,
};

pub const SCHEME: &str = "esach-pdf";

#[derive(Debug, PartialEq, Eq)]
enum Route<'a> {
    Doc(&'a str),
    Thumb(&'a str),
}

/// Dùng: `builder.register_asynchronous_uri_scheme_protocol(SCHEME, protocol::handler)`.
///
/// Bản bất đồng bộ + thread riêng để IO đọc file không chặn main thread/UI.
pub fn handler<R: Runtime>(
    ctx: UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let app = ctx.app_handle().clone();
    std::thread::spawn(move || {
        let response = respond(&app, &request);
        responder.respond(response);
    });
}

fn respond<R: Runtime>(app: &tauri::AppHandle<R>, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    // Preflight không cần tra DB.
    if request.method() == "OPTIONS" {
        return build(serve_file(std::path::Path::new(""), "OPTIONS", None));
    }

    match parse_route(request.uri().path()) {
        Some(Route::Doc(id)) => {
            let Some(path) = resolve_doc_path(app, id) else {
                return build(error(404, "document not found"));
            };
            let range = request.headers().get(RANGE).and_then(|v| v.to_str().ok());
            build(serve_file(&path, request.method().as_str(), range))
        }
        Some(Route::Thumb(id)) => {
            let Some(path) = resolve_thumb_path(app, id) else {
                return build(error(404, "thumbnail not found"));
            };
            let Ok(bytes) = std::fs::read(&path) else {
                return build(error(404, "thumbnail missing"));
            };
            let content_type = if bytes.starts_with(b"\x89PNG") {
                "image/png"
            } else {
                "image/webp"
            };
            build(super::serve::Served {
                status: 200,
                headers: vec![
                    ("Content-Type", content_type.into()),
                    ("Content-Length", bytes.len().to_string()),
                    ("Cache-Control", "public, max-age=31536000, immutable".into()),
                    ("Access-Control-Allow-Origin", "*".into()),
                ],
                body: bytes,
            })
        }
        None => build(error(400, "bad path")),
    }
}

fn is_valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// Phân tích `/doc/<id>`, `/doc%2F<id>`, `/thumb/<id>`, `/thumb%2F<id>`.
/// Chỉ nhận ký tự `[A-Za-z0-9-]` (UUID) để loại path traversal.
fn parse_route(path: &str) -> Option<Route<'_>> {
    if let Some(id) = path
        .strip_prefix("/doc/")
        .or_else(|| path.strip_prefix("/doc%2F"))
        .or_else(|| path.strip_prefix("/doc%2f"))
    {
        return is_valid_id(id).then_some(Route::Doc(id));
    }
    if let Some(id) = path
        .strip_prefix("/thumb/")
        .or_else(|| path.strip_prefix("/thumb%2F"))
        .or_else(|| path.strip_prefix("/thumb%2f"))
    {
        return is_valid_id(id).then_some(Route::Thumb(id));
    }
    None
}

fn resolve_doc_path<R: Runtime>(app: &tauri::AppHandle<R>, id: &str) -> Option<std::path::PathBuf> {
    let state = app.try_state::<PdfState>()?;
    let db = state.db.lock().ok()?;
    db.query_row(
        "SELECT file_path FROM pdf_documents WHERE id = ?1 AND deleted_at IS NULL",
        [id],
        |row| row.get::<_, String>(0),
    )
    .ok()
    .map(std::path::PathBuf::from)
}

fn resolve_thumb_path<R: Runtime>(app: &tauri::AppHandle<R>, id: &str) -> Option<std::path::PathBuf> {
    let state = app.try_state::<PdfState>()?;
    let db = state.db.lock().ok()?;
    db.query_row(
        "SELECT thumb_path FROM pdf_documents WHERE id = ?1 AND deleted_at IS NULL",
        [id],
        |row| row.get::<_, Option<String>>(0),
    )
    .ok()
    .flatten()
    .map(std::path::PathBuf::from)
}

fn error(status: u16, msg: &str) -> super::serve::Served {
    super::serve::Served {
        status,
        headers: vec![
            ("Content-Type", "text/plain; charset=utf-8".into()),
            ("Access-Control-Allow-Origin", "*".into()),
        ],
        body: msg.as_bytes().to_vec(),
    }
}

fn build(s: super::serve::Served) -> Response<Vec<u8>> {
    let mut b = Response::builder().status(s.status);
    for (k, v) in s.headers {
        b = b.header(k, v);
    }
    b.body(s.body).unwrap_or_else(|_| {
        Response::builder().status(500).body(Vec::new()).expect("static response")
    })
}

#[cfg(test)]
mod tests {
    use super::{parse_route, Route};

    #[test]
    fn accepts_uuid_paths() {
        let id = "3f2b8c1e-9a4d-4e0b-8f6a-1c2d3e4f5a6b";
        assert_eq!(parse_route(&format!("/doc/{id}")), Some(Route::Doc(id)));
        assert_eq!(parse_route(&format!("/doc%2F{id}")), Some(Route::Doc(id)));
        assert_eq!(parse_route(&format!("/doc%2f{id}")), Some(Route::Doc(id)));
        assert_eq!(parse_route(&format!("/thumb/{id}")), Some(Route::Thumb(id)));
        assert_eq!(parse_route(&format!("/thumb%2F{id}")), Some(Route::Thumb(id)));
    }

    #[test]
    fn rejects_traversal_and_junk() {
        assert_eq!(parse_route("/doc/../etc/passwd"), None);
        assert_eq!(parse_route("/doc/a/b"), None);
        assert_eq!(parse_route("/doc/"), None);
        assert_eq!(parse_route("/thumb/../secret"), None);
        assert_eq!(parse_route("/other/abc"), None);
    }
}

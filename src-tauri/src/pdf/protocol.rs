//! Custom URI protocol `esach-pdf://` — nối lõi `serve.rs` vào Tauri.
//!
//! URL phía frontend (xem `convertFileSrc` trong `pdfApi.ts`):
//! - Linux / macOS: `esach-pdf://localhost/doc/<id>`
//! - Windows / Android: `http://esach-pdf.localhost/doc/<id>`

use super::{serve::serve_file, PdfState};
use tauri::{
    http::{header::RANGE, Request, Response},
    Manager, Runtime, UriSchemeContext, UriSchemeResponder,
};

pub const SCHEME: &str = "esach-pdf";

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

    let Some(id) = doc_id_from_path(request.uri().path()) else {
        return build(error(400, "bad path"));
    };
    let Some(path) = resolve_path(app, id) else {
        return build(error(404, "document not found"));
    };

    let range = request.headers().get(RANGE).and_then(|v| v.to_str().ok());
    build(serve_file(&path, request.method().as_str(), range))
}

/// `/doc/<id>` hoặc `/doc%2F<id>` (do `convertFileSrc` của Tauri encode dấu `/`) -> `<id>`.
/// Chỉ nhận ký tự `[A-Za-z0-9-]` (UUID) để loại path traversal.
fn doc_id_from_path(path: &str) -> Option<&str> {
    let id = path
        .strip_prefix("/doc/")
        .or_else(|| path.strip_prefix("/doc%2F"))
        .or_else(|| path.strip_prefix("/doc%2f"))?;
    if !id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
        Some(id)
    } else {
        None
    }
}

fn resolve_path<R: Runtime>(app: &tauri::AppHandle<R>, id: &str) -> Option<std::path::PathBuf> {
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
    use super::doc_id_from_path;

    #[test]
    fn accepts_uuid_paths() {
        assert_eq!(
            doc_id_from_path("/doc/3f2b8c1e-9a4d-4e0b-8f6a-1c2d3e4f5a6b"),
            Some("3f2b8c1e-9a4d-4e0b-8f6a-1c2d3e4f5a6b")
        );
        assert_eq!(
            doc_id_from_path("/doc%2F3f2b8c1e-9a4d-4e0b-8f6a-1c2d3e4f5a6b"),
            Some("3f2b8c1e-9a4d-4e0b-8f6a-1c2d3e4f5a6b")
        );
        assert_eq!(
            doc_id_from_path("/doc%2f3f2b8c1e-9a4d-4e0b-8f6a-1c2d3e4f5a6b"),
            Some("3f2b8c1e-9a4d-4e0b-8f6a-1c2d3e4f5a6b")
        );
    }

    #[test]
    fn rejects_traversal_and_junk() {
        assert_eq!(doc_id_from_path("/doc/../etc/passwd"), None);
        assert_eq!(doc_id_from_path("/doc/a/b"), None);
        assert_eq!(doc_id_from_path("/doc/"), None);
        assert_eq!(doc_id_from_path("/other/abc"), None);
    }
}

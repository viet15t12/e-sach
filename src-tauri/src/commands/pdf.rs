//! Tauri commands của phân hệ PDF (P0: import, danh sách, mở tài liệu, tiến độ, thư mục).
//!
//! Chỉ truyền metadata/CRUD qua `invoke`; nội dung file đi qua `esach-pdf://`.

use crate::pdf::{metadata, now_ms, vault, PdfState};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, State};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PdfDocument {
    pub id: String,
    pub hash: String,
    pub folder_id: Option<String>,
    pub title: String,
    pub author: Option<String>,
    pub page_count: i64,
    pub file_size: i64,
    pub storage_mode: String,
    pub file_path: String,
    pub thumb_path: Option<String>,
    pub is_favorite: bool,
    pub status: String,
    pub added_at: i64,
    pub last_opened_at: Option<i64>,
}

const DOC_COLS: &str = "id, hash, folder_id, title, author, page_count, file_size, storage_mode, \
     file_path, thumb_path, is_favorite, status, added_at, last_opened_at";

fn row_to_doc(r: &Row) -> rusqlite::Result<PdfDocument> {
    Ok(PdfDocument {
        id: r.get(0)?,
        hash: r.get(1)?,
        folder_id: r.get(2)?,
        title: r.get(3)?,
        author: r.get(4)?,
        page_count: r.get(5)?,
        file_size: r.get(6)?,
        storage_mode: r.get(7)?,
        file_path: r.get(8)?,
        thumb_path: r.get(9)?,
        is_favorite: r.get::<_, i64>(10)? != 0,
        status: r.get(11)?,
        added_at: r.get(12)?,
        last_opened_at: r.get(13)?,
    })
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PdfProgress {
    pub doc_id: String,
    pub page: i64,
    pub scroll_ratio: f64,
    pub zoom: f64,
    pub view_mode: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfDocumentDetail {
    pub doc: PdfDocument,
    pub progress: PdfProgress,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfFolder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub sort: i64,
}

#[derive(Serialize)]
pub struct ImportFailure {
    pub path: String,
    pub error: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub added: Vec<PdfDocument>,
    pub duplicates: u32,
    pub failed: Vec<ImportFailure>,
}

#[derive(Serialize, Clone)]
struct ImportProgress {
    done: usize,
    total: usize,
}

fn lock<'a>(state: &'a State<PdfState>) -> Result<std::sync::MutexGuard<'a, Connection>, String> {
    state.db.lock().map_err(|_| "khoá CSDL PDF bị hỏng".to_string())
}

fn default_title(path: &Path) -> String {
    path.file_stem().and_then(|s| s.to_str()).unwrap_or("Không tên").to_string()
}

/// Import danh sách file PDF. `mode`: `"vault"` (mặc định) hoặc `"link"`.
///
/// P0 xử lý tuần tự và phát sự kiện `pdf://import-progress`; P1 sẽ song song hoá.
#[tauri::command]
pub async fn pdf_import_files(
    app: AppHandle,
    state: State<'_, PdfState>,
    paths: Vec<String>,
    folder_id: Option<String>,
    mode: Option<String>,
) -> Result<ImportReport, String> {
    let link = matches!(mode.as_deref(), Some("link"));
    let total = paths.len();
    let mut report = ImportReport::default();

    for (i, p) in paths.iter().enumerate() {
        let src = PathBuf::from(p);
        match import_one(&state, &src, folder_id.as_deref(), link) {
            Ok(Some(doc)) => report.added.push(doc),
            Ok(None) => report.duplicates += 1,
            Err(e) => report.failed.push(ImportFailure { path: p.clone(), error: e }),
        }
        let _ = app.emit("pdf://import-progress", ImportProgress { done: i + 1, total });
    }
    Ok(report)
}

/// `Ok(None)` = đã có tài liệu cùng SHA-256.
fn import_one(
    state: &PdfState,
    src: &Path,
    folder_id: Option<&str>,
    link: bool,
) -> Result<Option<PdfDocument>, String> {
    if !src.is_file() {
        return Err("không phải file".into());
    }
    // Hash + metadata chạy ngoài khoá CSDL.
    let meta = metadata::read_pdf_meta(src).map_err(|e| format!("đọc file: {e}"))?;

    {
        let db = state.db.lock().map_err(|_| "khoá CSDL PDF bị hỏng".to_string())?;
        let exists: Option<String> = db
            .query_row("SELECT id FROM pdf_documents WHERE hash = ?1", [&meta.hash], |r| r.get(0))
            .optional()
            .map_err(|e| e.to_string())?;
        if exists.is_some() {
            return Ok(None);
        }
    }

    let (mode, stored_path) = if link {
        ("link", src.to_path_buf())
    } else {
        let dest = vault::import_to_vault(src, &state.vault_dir, &meta.hash)
            .map_err(|e| format!("copy vào kho: {e}"))?;
        ("vault", dest)
    };

    let id = uuid::Uuid::new_v4().to_string();
    let now = now_ms();
    let title = meta.title.clone().unwrap_or_else(|| default_title(src));
    let db = state.db.lock().map_err(|_| "khoá CSDL PDF bị hỏng".to_string())?;
    db.execute(
        "INSERT INTO pdf_documents
           (id, hash, folder_id, title, author, page_count, file_size, storage_mode,
            file_path, added_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)",
        params![
            id,
            meta.hash,
            folder_id,
            title,
            meta.author,
            meta.page_count,
            meta.file_size as i64,
            mode,
            stored_path.to_string_lossy(),
            now
        ],
    )
    .map_err(|e| e.to_string())?;

    let doc = db
        .query_row(
            &format!("SELECT {DOC_COLS} FROM pdf_documents WHERE id = ?1"),
            [&id],
            row_to_doc,
        )
        .map_err(|e| e.to_string())?;
    Ok(Some(doc))
}

/// Danh sách tài liệu. `folder_id` rỗng/None = tất cả; `query` lọc theo tên/tác giả.
#[tauri::command]
pub fn pdf_list_documents(
    state: State<'_, PdfState>,
    folder_id: Option<String>,
    query: Option<String>,
) -> Result<Vec<PdfDocument>, String> {
    let db = lock(&state)?;
    let like = format!("%{}%", query.unwrap_or_default().replace('%', "\\%").replace('_', "\\_"));
    let sql = format!(
        "SELECT {DOC_COLS} FROM pdf_documents
         WHERE deleted_at IS NULL
           AND (?1 IS NULL OR folder_id = ?1)
           AND (title LIKE ?2 ESCAPE '\\' OR IFNULL(author, '') LIKE ?2 ESCAPE '\\')
         ORDER BY COALESCE(last_opened_at, added_at) DESC"
    );
    let mut stmt = db.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![folder_id, like], row_to_doc)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Metadata + tiến độ đọc (vài KB); cũng cập nhật `last_opened_at`.
#[tauri::command]
pub fn pdf_get_document(state: State<'_, PdfState>, id: String) -> Result<PdfDocumentDetail, String> {
    let db = lock(&state)?;
    let now = now_ms();
    db.execute(
        "UPDATE pdf_documents SET last_opened_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )
    .map_err(|e| e.to_string())?;

    let doc = db
        .query_row(
            &format!("SELECT {DOC_COLS} FROM pdf_documents WHERE id = ?1 AND deleted_at IS NULL"),
            [&id],
            row_to_doc,
        )
        .map_err(|_| "không tìm thấy tài liệu".to_string())?;

    let progress = db
        .query_row(
            "SELECT page, scroll_ratio, zoom, view_mode FROM pdf_progress WHERE doc_id = ?1",
            [&id],
            |r| {
                Ok(PdfProgress {
                    doc_id: id.clone(),
                    page: r.get(0)?,
                    scroll_ratio: r.get(1)?,
                    zoom: r.get(2)?,
                    view_mode: r.get(3)?,
                })
            },
        )
        .optional()
        .map_err(|e| e.to_string())?
        .unwrap_or(PdfProgress {
            doc_id: id.clone(),
            page: 1,
            scroll_ratio: 0.0,
            zoom: 1.0,
            view_mode: "continuous".into(),
        });

    Ok(PdfDocumentDetail { doc, progress })
}

#[tauri::command]
pub fn pdf_save_progress(state: State<'_, PdfState>, progress: PdfProgress) -> Result<(), String> {
    let db = lock(&state)?;
    db.execute(
        "INSERT INTO pdf_progress (doc_id, page, scroll_ratio, zoom, view_mode, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(doc_id) DO UPDATE SET
           page = excluded.page, scroll_ratio = excluded.scroll_ratio,
           zoom = excluded.zoom, view_mode = excluded.view_mode,
           updated_at = excluded.updated_at",
        params![
            progress.doc_id,
            progress.page,
            progress.scroll_ratio,
            progress.zoom,
            progress.view_mode,
            now_ms()
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn pdf_list_folders(state: State<'_, PdfState>) -> Result<Vec<PdfFolder>, String> {
    let db = lock(&state)?;
    let mut stmt = db
        .prepare("SELECT id, name, parent_id, sort FROM pdf_folders WHERE deleted_at IS NULL ORDER BY sort, name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(PdfFolder { id: r.get(0)?, name: r.get(1)?, parent_id: r.get(2)?, sort: r.get(3)? })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_create_folder(
    state: State<'_, PdfState>,
    name: String,
    parent_id: Option<String>,
) -> Result<PdfFolder, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("tên thư mục trống".into());
    }
    let db = lock(&state)?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = now_ms();
    db.execute(
        "INSERT INTO pdf_folders (id, name, parent_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, name, parent_id, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(PdfFolder { id, name, parent_id, sort: 0 })
}

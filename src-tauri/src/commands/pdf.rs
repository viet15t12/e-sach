//! Tauri commands của phân hệ PDF (P0 + P1: import đệ quy, thư mục ảo CRUD,
//! di chuyển/đổi tên/xoá/yêu thích/định vị lại file, lưu thumbnail cache).
//!
//! Chỉ truyền metadata/CRUD qua `invoke`; nội dung PDF & thumbnail đi qua `esach-pdf://`.

use crate::pdf::{metadata, now_ms, vault, PdfState};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, State};

#[derive(Serialize, Clone, Debug)]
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
    pub file_exists: bool,
    pub thumb_path: Option<String>,
    pub is_favorite: bool,
    pub status: String,
    pub added_at: i64,
    pub last_opened_at: Option<i64>,
    pub progress_page: Option<i64>,
}

const DOC_SELECT: &str = "SELECT d.id, d.hash, d.folder_id, d.title, d.author, d.page_count, \
     d.file_size, d.storage_mode, d.file_path, d.thumb_path, d.is_favorite, d.status, \
     d.added_at, d.last_opened_at, p.page \
     FROM pdf_documents d \
     LEFT JOIN pdf_progress p ON p.doc_id = d.id";

fn row_to_doc(r: &Row) -> rusqlite::Result<PdfDocument> {
    let file_path: String = r.get(8)?;
    let file_exists = Path::new(&file_path).is_file();
    Ok(PdfDocument {
        id: r.get(0)?,
        hash: r.get(1)?,
        folder_id: r.get(2)?,
        title: r.get(3)?,
        author: r.get(4)?,
        page_count: r.get(5)?,
        file_size: r.get(6)?,
        storage_mode: r.get(7)?,
        file_path,
        file_exists,
        thumb_path: r.get(9)?,
        is_favorite: r.get::<_, i64>(10)? != 0,
        status: r.get(11)?,
        added_at: r.get(12)?,
        last_opened_at: r.get(13)?,
        progress_page: r.get(14)?,
    })
}

fn fetch_doc_by_id(db: &Connection, id: &str) -> Result<PdfDocument, String> {
    db.query_row(
        &format!("{DOC_SELECT} WHERE d.id = ?1 AND d.deleted_at IS NULL"),
        [id],
        row_to_doc,
    )
    .map_err(|_| "không tìm thấy tài liệu".to_string())
}

#[derive(Serialize, Deserialize, Clone, Debug)]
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

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PdfFolder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub sort: i64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PdfAnnotation {
    pub id: String,
    pub doc_id: String,
    pub page: i64,
    #[serde(rename = "type")]
    pub ann_type: String,
    pub color: String,
    pub opacity: f64,
    pub payload_json: String,
    pub quote: Option<String>,
    pub body_md: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatePdfAnnotationInput {
    pub doc_id: String,
    pub page: i64,
    #[serde(rename = "type")]
    pub ann_type: String,
    pub color: Option<String>,
    pub opacity: Option<f64>,
    pub payload_json: String,
    pub quote: Option<String>,
    pub body_md: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdatePdfAnnotationInput {
    pub id: String,
    pub color: Option<String>,
    pub opacity: Option<f64>,
    pub payload_json: Option<String>,
    pub body_md: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PdfBookmark {
    pub id: String,
    pub doc_id: String,
    pub page: i64,
    pub title: String,
    pub created_at: i64,
    pub updated_at: i64,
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

/// Import danh sách file/thư mục PDF. `mode`: `"vault"` (mặc định) hoặc `"link"`.
///
/// Duyệt đệ quy thư mục tìm `.pdf`, tính SHA-256 + đọc metadata trên blocking thread
/// và phát sự kiện `pdf://import-progress` về UI.
#[tauri::command]
pub async fn pdf_import_files(
    app: AppHandle,
    state: State<'_, PdfState>,
    paths: Vec<String>,
    folder_id: Option<String>,
    mode: Option<String>,
) -> Result<ImportReport, String> {
    let link = matches!(mode.as_deref(), Some("link"));
    let input_paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    let pdf_files = vault::collect_pdf_files(&input_paths);
    let total = pdf_files.len();
    let mut report = ImportReport::default();

    for (i, src) in pdf_files.iter().enumerate() {
        let src_clone = src.clone();
        let meta_res = tauri::async_runtime::spawn_blocking(move || metadata::read_pdf_meta(&src_clone))
            .await
            .map_err(|e| format!("luồng đọc file lỗi: {e}"))?;

        match meta_res {
            Ok(meta) => match import_with_meta(&state, src, meta, folder_id.as_deref(), link) {
                Ok(Some(doc)) => report.added.push(doc),
                Ok(None) => report.duplicates += 1,
                Err(e) => report.failed.push(ImportFailure {
                    path: src.to_string_lossy().to_string(),
                    error: e,
                }),
            },
            Err(e) => report.failed.push(ImportFailure {
                path: src.to_string_lossy().to_string(),
                error: format!("đọc file: {e}"),
            }),
        }
        let _ = app.emit("pdf://import-progress", ImportProgress { done: i + 1, total });
    }
    Ok(report)
}

/// `Ok(None)` = đã có tài liệu đang hoạt động cùng SHA-256.
fn import_with_meta(
    state: &PdfState,
    src: &Path,
    meta: metadata::PdfMeta,
    folder_id: Option<&str>,
    link: bool,
) -> Result<Option<PdfDocument>, String> {
    let existing: Option<(String, Option<i64>)> = {
        let db = state.db.lock().map_err(|_| "khoá CSDL PDF bị hỏng".to_string())?;
        db.query_row(
            "SELECT id, deleted_at FROM pdf_documents WHERE hash = ?1",
            [&meta.hash],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?
    };

    if let Some((_, None)) = existing {
        return Ok(None);
    }

    let (mode, stored_path) = if link {
        ("link", src.to_path_buf())
    } else {
        let dest = vault::import_to_vault(src, &state.vault_dir, &meta.hash)
            .map_err(|e| format!("copy vào kho: {e}"))?;
        ("vault", dest)
    };

    let now = now_ms();
    let title = meta.title.clone().unwrap_or_else(|| default_title(src));
    let db = state.db.lock().map_err(|_| "khoá CSDL PDF bị hỏng".to_string())?;

    // Nếu trước đó tài liệu cùng hash đã bị xoá mềm, khôi phục bản ghi cũ để không vi phạm UNIQUE(hash).
    let id = if let Some((old_id, Some(_))) = existing {
        db.execute(
            "UPDATE pdf_documents
             SET folder_id = ?2, title = ?3, author = ?4, page_count = ?5, file_size = ?6,
                 storage_mode = ?7, file_path = ?8, deleted_at = NULL, added_at = ?9, updated_at = ?9
             WHERE id = ?1",
            params![
                old_id,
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
        old_id
    } else {
        let new_id = uuid::Uuid::new_v4().to_string();
        db.execute(
            "INSERT INTO pdf_documents
               (id, hash, folder_id, title, author, page_count, file_size, storage_mode,
                file_path, added_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)",
            params![
                new_id,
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
        new_id
    };

    fetch_doc_by_id(&db, &id).map(Some)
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
        "{DOC_SELECT}
         WHERE d.deleted_at IS NULL
           AND (?1 IS NULL OR d.folder_id = ?1)
           AND (d.title LIKE ?2 ESCAPE '\\' OR IFNULL(d.author, '') LIKE ?2 ESCAPE '\\')
         ORDER BY COALESCE(d.last_opened_at, d.added_at) DESC"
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

    let doc = fetch_doc_by_id(&db, &id)?;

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
pub fn pdf_rename_document(
    state: State<'_, PdfState>,
    id: String,
    title: String,
) -> Result<PdfDocument, String> {
    let db = lock(&state)?;
    rename_document_inner(&db, &id, &title)
}

fn rename_document_inner(db: &Connection, id: &str, title: &str) -> Result<PdfDocument, String> {
    let title = title.trim();
    if title.is_empty() {
        return Err("tên tài liệu trống".into());
    }
    let changed = db
        .execute(
            "UPDATE pdf_documents SET title = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, title, now_ms()],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("không tìm thấy tài liệu".into());
    }
    fetch_doc_by_id(db, id)
}

#[tauri::command]
pub fn pdf_move_document(
    state: State<'_, PdfState>,
    id: String,
    folder_id: Option<String>,
) -> Result<PdfDocument, String> {
    let db = lock(&state)?;
    move_document_inner(&db, &id, folder_id.as_deref())
}

fn move_document_inner(
    db: &Connection,
    id: &str,
    folder_id: Option<&str>,
) -> Result<PdfDocument, String> {
    let changed = db
        .execute(
            "UPDATE pdf_documents SET folder_id = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, folder_id, now_ms()],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("không tìm thấy tài liệu".into());
    }
    fetch_doc_by_id(db, id)
}

#[tauri::command]
pub fn pdf_toggle_favorite(state: State<'_, PdfState>, id: String) -> Result<bool, String> {
    let db = lock(&state)?;
    toggle_favorite_inner(&db, &id)
}

fn toggle_favorite_inner(db: &Connection, id: &str) -> Result<bool, String> {
    let current: i64 = db
        .query_row(
            "SELECT is_favorite FROM pdf_documents WHERE id = ?1 AND deleted_at IS NULL",
            [id],
            |r| r.get(0),
        )
        .map_err(|_| "không tìm thấy tài liệu".to_string())?;
    let next = if current == 0 { 1 } else { 0 };
    db.execute(
        "UPDATE pdf_documents SET is_favorite = ?2, updated_at = ?3 WHERE id = ?1",
        params![id, next, now_ms()],
    )
    .map_err(|e| e.to_string())?;
    Ok(next != 0)
}

#[tauri::command]
pub fn pdf_delete_document(state: State<'_, PdfState>, id: String) -> Result<(), String> {
    let db = lock(&state)?;
    delete_document_inner(&db, &id)
}

fn delete_document_inner(db: &Connection, id: &str) -> Result<(), String> {
    let info: Option<(String, String, Option<String>)> = db
        .query_row(
            "SELECT storage_mode, file_path, thumb_path FROM pdf_documents WHERE id = ?1 AND deleted_at IS NULL",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let Some((storage_mode, file_path, thumb_path)) = info else {
        return Err("không tìm thấy tài liệu".into());
    };

    let now = now_ms();
    db.execute(
        "UPDATE pdf_documents SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1",
        params![id, now],
    )
    .map_err(|e| e.to_string())?;

    if storage_mode == "vault" {
        let _ = std::fs::remove_file(&file_path);
    }
    if let Some(tp) = thumb_path {
        let _ = std::fs::remove_file(tp);
    }
    Ok(())
}

/// Định vị lại file gốc cho tài liệu chế độ `link` bị di chuyển ngoài OS.
#[tauri::command]
pub fn pdf_relink_document(
    state: State<'_, PdfState>,
    id: String,
    new_path: String,
) -> Result<PdfDocument, String> {
    let path = Path::new(&new_path);
    if !path.is_file() {
        return Err("đường dẫn mới không phải file hợp lệ".into());
    }
    let meta = metadata::read_pdf_meta(path).map_err(|e| format!("đọc file: {e}"))?;
    let db = lock(&state)?;
    let changed = db
        .execute(
            "UPDATE pdf_documents
             SET file_path = ?2, file_size = ?3, page_count = CASE WHEN ?4 > 0 THEN ?4 ELSE page_count END,
                 updated_at = ?5
             WHERE id = ?1 AND deleted_at IS NULL",
            params![id, new_path, meta.file_size as i64, meta.page_count, now_ms()],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("không tìm thấy tài liệu".into());
    }
    fetch_doc_by_id(&db, &id)
}

/// Lưu ảnh thumbnail trang 1 (WebP/PNG) vào `pdf_thumbs/<sha256>.webp` và cập nhật `thumb_path`.
#[tauri::command]
pub fn pdf_save_thumbnail(
    state: State<'_, PdfState>,
    id: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    if bytes.is_empty() {
        return Err("dữ liệu thumbnail trống".into());
    }
    let hash: String = {
        let db = lock(&state)?;
        db.query_row(
            "SELECT hash FROM pdf_documents WHERE id = ?1 AND deleted_at IS NULL",
            [&id],
            |r| r.get(0),
        )
        .map_err(|_| "không tìm thấy tài liệu".to_string())?
    };

    let dest = vault::save_thumbnail(&state.thumbs_dir, &hash, &bytes)
        .map_err(|e| format!("lưu thumbnail: {e}"))?;
    let dest_str = dest.to_string_lossy().to_string();

    let db = lock(&state)?;
    db.execute(
        "UPDATE pdf_documents SET thumb_path = ?2, updated_at = ?3 WHERE id = ?1",
        params![id, dest_str, now_ms()],
    )
    .map_err(|e| e.to_string())?;
    Ok(dest_str)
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
    let db = lock(&state)?;
    create_folder_inner(&db, &name, parent_id)
}

fn create_folder_inner(
    db: &Connection,
    name: &str,
    parent_id: Option<String>,
) -> Result<PdfFolder, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("tên thư mục trống".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let now = now_ms();
    db.execute(
        "INSERT INTO pdf_folders (id, name, parent_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, name, parent_id, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(PdfFolder { id, name, parent_id, sort: 0 })
}

#[tauri::command]
pub fn pdf_rename_folder(
    state: State<'_, PdfState>,
    id: String,
    name: String,
) -> Result<PdfFolder, String> {
    let db = lock(&state)?;
    rename_folder_inner(&db, &id, &name)
}

fn rename_folder_inner(db: &Connection, id: &str, name: &str) -> Result<PdfFolder, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("tên thư mục trống".into());
    }
    let changed = db
        .execute(
            "UPDATE pdf_folders SET name = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, name, now_ms()],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("không tìm thấy thư mục".into());
    }
    db.query_row(
        "SELECT id, name, parent_id, sort FROM pdf_folders WHERE id = ?1",
        [id],
        |r| Ok(PdfFolder { id: r.get(0)?, name: r.get(1)?, parent_id: r.get(2)?, sort: r.get(3)? }),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_move_folder(
    state: State<'_, PdfState>,
    id: String,
    parent_id: Option<String>,
) -> Result<PdfFolder, String> {
    let db = lock(&state)?;
    move_folder_inner(&db, &id, parent_id.as_deref())
}

fn move_folder_inner(
    db: &Connection,
    id: &str,
    parent_id: Option<&str>,
) -> Result<PdfFolder, String> {
    if let Some(target_parent) = parent_id {
        if target_parent == id {
            return Err("không thể di chuyển thư mục vào chính nó".into());
        }
        // Chống vòng lặp: kiểm tra target_parent không phải hậu duệ của id.
        let mut cursor = Some(target_parent.to_string());
        let mut visited = HashSet::new();
        while let Some(curr) = cursor {
            if !visited.insert(curr.clone()) {
                break;
            }
            if curr == id {
                return Err("không thể di chuyển thư mục vào thư mục con của nó".into());
            }
            cursor = db
                .query_row(
                    "SELECT parent_id FROM pdf_folders WHERE id = ?1 AND deleted_at IS NULL",
                    [&curr],
                    |r| r.get::<_, Option<String>>(0),
                )
                .optional()
                .map_err(|e| e.to_string())?
                .flatten();
        }
    }

    let changed = db
        .execute(
            "UPDATE pdf_folders SET parent_id = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, parent_id, now_ms()],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("không tìm thấy thư mục".into());
    }
    db.query_row(
        "SELECT id, name, parent_id, sort FROM pdf_folders WHERE id = ?1",
        [id],
        |r| Ok(PdfFolder { id: r.get(0)?, name: r.get(1)?, parent_id: r.get(2)?, sort: r.get(3)? }),
    )
    .map_err(|e| e.to_string())
}

/// Xoá mềm thư mục và toàn bộ thư mục con; tài liệu bên trong được chuyển về Chưa phân loại (`folder_id = NULL`).
#[tauri::command]
pub fn pdf_delete_folder(state: State<'_, PdfState>, id: String) -> Result<(), String> {
    let db = lock(&state)?;
    delete_folder_inner(&db, &id)
}

fn delete_folder_inner(db: &Connection, id: &str) -> Result<(), String> {
    let mut to_delete = vec![id.to_string()];
    let mut idx = 0;
    while idx < to_delete.len() {
        let cur = to_delete[idx].clone();
        idx += 1;
        let mut stmt = db
            .prepare("SELECT id FROM pdf_folders WHERE parent_id = ?1 AND deleted_at IS NULL")
            .map_err(|e| e.to_string())?;
        let children: Vec<String> = stmt
            .query_map([&cur], |r| r.get(0))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        to_delete.extend(children);
    }

    let now = now_ms();
    for fid in &to_delete {
        db.execute(
            "UPDATE pdf_documents SET folder_id = NULL, updated_at = ?2 WHERE folder_id = ?1 AND deleted_at IS NULL",
            params![fid, now],
        )
        .map_err(|e| e.to_string())?;
        db.execute(
            "UPDATE pdf_folders SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![fid, now],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ============================================================================
// P3: Chú thích không phá huỷ (pdf_annotations) & Bookmark trang (pdf_bookmarks)
// ============================================================================

fn row_to_annotation(r: &Row) -> rusqlite::Result<PdfAnnotation> {
    Ok(PdfAnnotation {
        id: r.get(0)?,
        doc_id: r.get(1)?,
        page: r.get(2)?,
        ann_type: r.get(3)?,
        color: r.get(4)?,
        opacity: r.get(5)?,
        payload_json: r.get(6)?,
        quote: r.get(7)?,
        body_md: r.get(8)?,
        created_at: r.get(9)?,
        updated_at: r.get(10)?,
    })
}

const ANN_COLS: &str =
    "id, doc_id, page, type, color, opacity, payload_json, quote, body_md, created_at, updated_at";

#[tauri::command]
pub fn pdf_list_annotations(
    state: State<'_, PdfState>,
    doc_id: String,
) -> Result<Vec<PdfAnnotation>, String> {
    let db = lock(&state)?;
    list_annotations_inner(&db, &doc_id)
}

fn list_annotations_inner(db: &Connection, doc_id: &str) -> Result<Vec<PdfAnnotation>, String> {
    let mut stmt = db
        .prepare(&format!(
            "SELECT {ANN_COLS} FROM pdf_annotations
             WHERE doc_id = ?1 AND deleted_at IS NULL
             ORDER BY page ASC, created_at ASC"
        ))
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([doc_id], row_to_annotation)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_create_annotation(
    state: State<'_, PdfState>,
    input: CreatePdfAnnotationInput,
) -> Result<PdfAnnotation, String> {
    let db = lock(&state)?;
    create_annotation_inner(&db, input)
}

fn create_annotation_inner(
    db: &Connection,
    input: CreatePdfAnnotationInput,
) -> Result<PdfAnnotation, String> {
    let valid_types = [
        "highlight",
        "underline",
        "strikeout",
        "note",
        "textbox",
        "ink",
        "shape",
        "image",
    ];
    if !valid_types.contains(&input.ann_type.as_str()) {
        return Err(format!("loại chú thích không hợp lệ: {}", input.ann_type));
    }
    let id = uuid::Uuid::new_v4().to_string();
    let now = now_ms();
    let color = input.color.unwrap_or_else(|| "#FDE047".to_string());
    let opacity = input.opacity.unwrap_or(0.4);
    let body_md = input.body_md.unwrap_or_default();

    db.execute(
        "INSERT INTO pdf_annotations
           (id, doc_id, page, type, color, opacity, payload_json, quote, body_md, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)",
        params![
            id,
            input.doc_id,
            input.page,
            input.ann_type,
            color,
            opacity,
            input.payload_json,
            input.quote,
            body_md,
            now
        ],
    )
    .map_err(|e| e.to_string())?;

    db.query_row(
        &format!("SELECT {ANN_COLS} FROM pdf_annotations WHERE id = ?1"),
        [&id],
        row_to_annotation,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_update_annotation(
    state: State<'_, PdfState>,
    input: UpdatePdfAnnotationInput,
) -> Result<PdfAnnotation, String> {
    let db = lock(&state)?;
    update_annotation_inner(&db, input)
}

fn update_annotation_inner(
    db: &Connection,
    input: UpdatePdfAnnotationInput,
) -> Result<PdfAnnotation, String> {
    let changed = db
        .execute(
            "UPDATE pdf_annotations
             SET color = COALESCE(?2, color),
                 opacity = COALESCE(?3, opacity),
                 payload_json = COALESCE(?4, payload_json),
                 body_md = COALESCE(?5, body_md),
                 updated_at = ?6
             WHERE id = ?1 AND deleted_at IS NULL",
            params![
                input.id,
                input.color,
                input.opacity,
                input.payload_json,
                input.body_md,
                now_ms()
            ],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("không tìm thấy chú thích".into());
    }
    db.query_row(
        &format!("SELECT {ANN_COLS} FROM pdf_annotations WHERE id = ?1"),
        [&input.id],
        row_to_annotation,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_delete_annotation(state: State<'_, PdfState>, id: String) -> Result<(), String> {
    let db = lock(&state)?;
    delete_annotation_inner(&db, &id)
}

fn delete_annotation_inner(db: &Connection, id: &str) -> Result<(), String> {
    let now = now_ms();
    db.execute(
        "UPDATE pdf_annotations SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn row_to_bookmark(r: &Row) -> rusqlite::Result<PdfBookmark> {
    Ok(PdfBookmark {
        id: r.get(0)?,
        doc_id: r.get(1)?,
        page: r.get(2)?,
        title: r.get(3)?,
        created_at: r.get(4)?,
        updated_at: r.get(5)?,
    })
}

#[tauri::command]
pub fn pdf_list_bookmarks(
    state: State<'_, PdfState>,
    doc_id: String,
) -> Result<Vec<PdfBookmark>, String> {
    let db = lock(&state)?;
    list_bookmarks_inner(&db, &doc_id)
}

fn list_bookmarks_inner(db: &Connection, doc_id: &str) -> Result<Vec<PdfBookmark>, String> {
    let mut stmt = db
        .prepare(
            "SELECT id, doc_id, page, title, created_at, updated_at FROM pdf_bookmarks
             WHERE doc_id = ?1 AND deleted_at IS NULL
             ORDER BY page ASC, created_at ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([doc_id], row_to_bookmark)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_create_bookmark(
    state: State<'_, PdfState>,
    doc_id: String,
    page: i64,
    title: Option<String>,
) -> Result<PdfBookmark, String> {
    let db = lock(&state)?;
    create_bookmark_inner(&db, &doc_id, page, title.as_deref().unwrap_or(""))
}

fn create_bookmark_inner(
    db: &Connection,
    doc_id: &str,
    page: i64,
    title: &str,
) -> Result<PdfBookmark, String> {
    let id = uuid::Uuid::new_v4().to_string();
    let now = now_ms();
    let title = title.trim();
    db.execute(
        "INSERT INTO pdf_bookmarks (id, doc_id, page, title, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
        params![id, doc_id, page, title, now],
    )
    .map_err(|e| e.to_string())?;
    db.query_row(
        "SELECT id, doc_id, page, title, created_at, updated_at FROM pdf_bookmarks WHERE id = ?1",
        [&id],
        row_to_bookmark,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_update_bookmark(
    state: State<'_, PdfState>,
    id: String,
    title: String,
) -> Result<PdfBookmark, String> {
    let db = lock(&state)?;
    let changed = db
        .execute(
            "UPDATE pdf_bookmarks SET title = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, title.trim(), now_ms()],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("không tìm thấy bookmark".into());
    }
    db.query_row(
        "SELECT id, doc_id, page, title, created_at, updated_at FROM pdf_bookmarks WHERE id = ?1",
        [&id],
        row_to_bookmark,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pdf_delete_bookmark(state: State<'_, PdfState>, id: String) -> Result<(), String> {
    let db = lock(&state)?;
    delete_bookmark_inner(&db, &id)
}

fn delete_bookmark_inner(db: &Connection, id: &str) -> Result<(), String> {
    let now = now_ms();
    db.execute(
        "UPDATE pdf_bookmarks SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_state(tag: &str) -> (PdfState, PathBuf) {
        let root = std::env::temp_dir().join(format!("esach_pdf_cmd_{tag}_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).unwrap();
        let state = PdfState::init(&root.join("test.sqlite"), &root).unwrap();
        (state, root)
    }

    #[test]
    fn folder_crud_and_cycle_prevention() {
        let (state, root) = test_state("folder_crud");
        let db = state.db.lock().unwrap();

        let parent = create_folder_inner(&db, "Học tập", None).unwrap();
        let child = create_folder_inner(&db, "KTMT", Some(parent.id.clone())).unwrap();

        let renamed = rename_folder_inner(&db, &child.id, "Kiến trúc máy tính").unwrap();
        assert_eq!(renamed.name, "Kiến trúc máy tính");

        // Không cho di chuyển thư mục vào chính nó hoặc vào con của nó
        assert!(move_folder_inner(&db, &parent.id, Some(&parent.id)).is_err());
        assert!(move_folder_inner(&db, &parent.id, Some(&child.id)).is_err());

        // Di chuyển child ra gốc hợp lệ
        let moved = move_folder_inner(&db, &child.id, None).unwrap();
        assert_eq!(moved.parent_id, None);

        // Xoá parent không làm mất doc bên trong
        delete_folder_inner(&db, &parent.id).unwrap();
        let remaining: i64 = db
            .query_row("SELECT COUNT(*) FROM pdf_folders WHERE deleted_at IS NULL", [], |r| r.get(0))
            .unwrap();
        assert_eq!(remaining, 1);

        drop(db);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn document_lifecycle_and_reimport_after_delete() {
        let (state, root) = test_state("doc_lifecycle");
        let sample_pdf = root.join("sample.pdf");
        std::fs::write(&sample_pdf, b"%PDF-1.4\n%%EOF\n").unwrap();

        let meta = metadata::read_pdf_meta(&sample_pdf).unwrap();
        let doc = import_with_meta(&state, &sample_pdf, meta.clone(), None, false)
            .unwrap()
            .expect("should insert");
        assert_eq!(doc.title, "sample");
        assert!(doc.file_exists);

        // Trùng SHA-256 bị bỏ qua
        assert!(import_with_meta(&state, &sample_pdf, meta.clone(), None, false).unwrap().is_none());

        {
            let db = state.db.lock().unwrap();
            let folder = create_folder_inner(&db, "Sách", None).unwrap();
            let renamed = rename_document_inner(&db, &doc.id, "Giáo trình mẫu").unwrap();
            assert_eq!(renamed.title, "Giáo trình mẫu");

            let moved = move_document_inner(&db, &doc.id, Some(&folder.id)).unwrap();
            assert_eq!(moved.folder_id.as_deref(), Some(folder.id.as_str()));

            assert!(toggle_favorite_inner(&db, &doc.id).unwrap());
            assert!(!toggle_favorite_inner(&db, &doc.id).unwrap());

            delete_document_inner(&db, &doc.id).unwrap();
        }

        // Import lại cùng file sau khi đã xoá phải khôi phục được
        let restored = import_with_meta(&state, &sample_pdf, meta, None, false)
            .unwrap()
            .expect("should restore soft-deleted doc");
        assert_eq!(restored.id, doc.id);

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn annotations_and_bookmarks_crud() {
        let (state, root) = test_state("ann_bm_crud");
        let sample_pdf = root.join("study.pdf");
        std::fs::write(&sample_pdf, b"%PDF-1.4\n%%EOF\n").unwrap();
        let meta = metadata::read_pdf_meta(&sample_pdf).unwrap();
        let doc = import_with_meta(&state, &sample_pdf, meta, None, false)
            .unwrap()
            .unwrap();

        let db = state.db.lock().unwrap();
        let ann = create_annotation_inner(
            &db,
            CreatePdfAnnotationInput {
                doc_id: doc.id.clone(),
                page: 2,
                ann_type: "highlight".into(),
                color: Some("#FDE047".into()),
                opacity: Some(0.45),
                payload_json: r#"{"rects":[{"x":0.1,"y":0.2,"w":0.5,"h":0.03}]}"#.into(),
                quote: Some("Kiến trúc đường ống".into()),
                body_md: Some("Cần nhớ phần này".into()),
            },
        )
        .unwrap();
        assert_eq!(list_annotations_inner(&db, &doc.id).unwrap().len(), 1);

        let updated = update_annotation_inner(
            &db,
            UpdatePdfAnnotationInput {
                id: ann.id.clone(),
                color: Some("#86EFAC".into()),
                opacity: None,
                payload_json: None,
                body_md: Some("Đã cập nhật ghi chú".into()),
            },
        )
        .unwrap();
        assert_eq!(updated.color, "#86EFAC");
        assert_eq!(updated.body_md, "Đã cập nhật ghi chú");

        delete_annotation_inner(&db, &ann.id).unwrap();
        assert!(list_annotations_inner(&db, &doc.id).unwrap().is_empty());

        let bm = create_bookmark_inner(&db, &doc.id, 5, "Chương 2").unwrap();
        assert_eq!(list_bookmarks_inner(&db, &doc.id).unwrap().len(), 1);
        delete_bookmark_inner(&db, &bm.id).unwrap();
        assert!(list_bookmarks_inner(&db, &doc.id).unwrap().is_empty());

        drop(db);
        let _ = std::fs::remove_dir_all(&root);
    }
}

//! Phân hệ PDF — độc lập hoàn toàn với phân hệ EPUB.
//!
//! Có kết nối SQLite riêng (`PdfState`), thư mục lưu trữ riêng
//! (`pdf_vault/`, `pdf_thumbs/`) và migration riêng (`003_pdf_module.sql`),
//! nên có thể gỡ cả module mà không ảnh hưởng EPUB.

pub mod metadata;
pub mod page_ops;
pub mod protocol;
pub mod range;
pub mod serve;
pub mod vault;

use rusqlite::Connection;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

/// Migration 003 nhúng vào binary; toàn bộ câu lệnh là `IF NOT EXISTS`
/// nên chạy lại mỗi lần khởi động vẫn an toàn.
const MIGRATION_003: &str = include_str!("../db/migrations/003_pdf_module.sql");

/// Trạng thái dùng chung của phân hệ PDF, đăng ký bằng `app.manage(...)`.
pub struct PdfState {
    pub db: Mutex<Connection>,
    pub vault_dir: PathBuf,
    pub thumbs_dir: PathBuf,
}

impl PdfState {
    /// `db_path`: file SQLite của app (dùng chung file, khác connection với EPUB).
    /// `app_data_dir`: nơi tạo `pdf_vault/` và `pdf_thumbs/`.
    pub fn init(db_path: &Path, app_data_dir: &Path) -> Result<Self, String> {
        let vault_dir = app_data_dir.join("pdf_vault");
        let thumbs_dir = app_data_dir.join("pdf_thumbs");
        fs::create_dir_all(&vault_dir).map_err(|e| format!("tạo pdf_vault: {e}"))?;
        fs::create_dir_all(&thumbs_dir).map_err(|e| format!("tạo pdf_thumbs: {e}"))?;

        let conn = Connection::open(db_path).map_err(|e| format!("mở SQLite: {e}"))?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA busy_timeout = 5000;",
        )
        .map_err(|e| format!("PRAGMA: {e}"))?;
        conn.execute_batch(MIGRATION_003)
            .map_err(|e| format!("migration 003: {e}"))?;

        Ok(Self { db: Mutex::new(conn), vault_dir, thumbs_dir })
    }
}

/// Thời gian hiện tại theo mili-giây Unix (khớp các cột `*_at INTEGER`).
pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub mod migrations;
pub mod models;

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, Row};
use uuid::Uuid;

use crate::db::models::{
    Book, ColorLabel, CreateHighlightInput, Highlight, ReadingProgress, SettingEntry,
    UpdateHighlightInput,
};
use crate::error::{AppError, AppResult};

pub struct Database {
    conn: Mutex<Connection>,
    path: PathBuf,
}

pub struct NewBook {
    pub hash: String,
    pub title: Option<String>,
    pub author: Option<String>,
    pub language: Option<String>,
    pub cover_path: Option<String>,
    pub file_path: String,
}

impl Database {
    pub fn open(path: &Path) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut conn = Connection::open(path)?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
        migrations::run_migrations(&mut conn)?;
        ensure_device_id(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
            path: path.to_path_buf(),
        })
    }

    #[cfg(test)]
    pub fn open_in_memory() -> AppResult<Self> {
        let mut conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrations::run_migrations(&mut conn)?;
        ensure_device_id(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
            path: PathBuf::from(":memory:"),
        })
    }

    pub fn path_string(&self) -> String {
        self.path.to_string_lossy().to_string()
    }

    fn lock_conn(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|e| AppError::Lock(e.to_string()))
    }

    pub fn get_meta(&self, key: &str) -> AppResult<Option<String>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare("SELECT value FROM app_meta WHERE key = ?1")?;
        let mut rows = stmt.query([key])?;
        if let Some(row) = rows.next()? {
            Ok(Some(row.get(0)?))
        } else {
            Ok(None)
        }
    }

    pub fn get_device_id(&self) -> AppResult<String> {
        self.get_meta("device_id")?
            .ok_or_else(|| AppError::NotFound("device_id".to_string()))
    }

    pub fn get_schema_version(&self) -> AppResult<u32> {
        let raw = self.get_meta("schema_version")?.unwrap_or_else(|| "0".into());
        Ok(raw.parse::<u32>().unwrap_or(0))
    }

    pub fn get_settings(&self) -> AppResult<Vec<SettingEntry>> {
        let conn = self.lock_conn()?;
        let mut stmt =
            conn.prepare("SELECT key, value, updated_at FROM settings ORDER BY key ASC")?;
        let rows = stmt.query_map([], |row| {
            Ok(SettingEntry {
                key: row.get(0)?,
                value: row.get(1)?,
                updated_at: row.get(2)?,
            })
        })?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item?);
        }
        Ok(out)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> AppResult<SettingEntry> {
        let now = now_millis();
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![key, value, now],
        )?;
        Ok(SettingEntry {
            key: key.to_string(),
            value: value.to_string(),
            updated_at: now,
        })
    }

    pub fn get_color_labels(&self) -> AppResult<Vec<ColorLabel>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT color, label, hex, sort FROM color_labels ORDER BY sort ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(ColorLabel {
                color: row.get(0)?,
                label: row.get(1)?,
                hex: row.get(2)?,
                sort: row.get(3)?,
            })
        })?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item?);
        }
        Ok(out)
    }

    pub fn update_color_label(
        &self,
        color: &str,
        label: &str,
        hex: Option<&str>,
    ) -> AppResult<ColorLabel> {
        let trimmed = label.trim();
        if trimmed.is_empty() {
            return Err(AppError::InvalidInput("Color label cannot be empty".into()));
        }
        let conn = self.lock_conn()?;
        let changed = if let Some(h) = hex {
            conn.execute(
                "UPDATE color_labels SET label = ?1, hex = ?2 WHERE color = ?3",
                params![trimmed, h, color],
            )?
        } else {
            conn.execute(
                "UPDATE color_labels SET label = ?1 WHERE color = ?2",
                params![trimmed, color],
            )?
        };
        if changed == 0 {
            return Err(AppError::NotFound(format!("Color label {color}")));
        }
        let updated = conn.query_row(
            "SELECT color, label, hex, sort FROM color_labels WHERE color = ?1",
            [color],
            |row| {
                Ok(ColorLabel {
                    color: row.get(0)?,
                    label: row.get(1)?,
                    hex: row.get(2)?,
                    sort: row.get(3)?,
                })
            },
        )?;
        Ok(updated)
    }

    pub fn list_highlights(&self, book_id: Option<&str>) -> AppResult<Vec<Highlight>> {
        let conn = self.lock_conn()?;
        let mut out = Vec::new();
        if let Some(bid) = book_id {
            let mut stmt = conn.prepare(
                "SELECT id, book_id, cfi_range, quote, chapter, color, style,
                        created_at, updated_at, deleted_at, device_id
                 FROM highlights
                 WHERE book_id = ?1 AND deleted_at IS NULL
                 ORDER BY created_at DESC",
            )?;
            let rows = stmt.query_map([bid], map_highlight_row)?;
            for item in rows {
                out.push(item?);
            }
        } else {
            let mut stmt = conn.prepare(
                "SELECT id, book_id, cfi_range, quote, chapter, color, style,
                        created_at, updated_at, deleted_at, device_id
                 FROM highlights
                 WHERE deleted_at IS NULL
                 ORDER BY created_at DESC",
            )?;
            let rows = stmt.query_map([], map_highlight_row)?;
            for item in rows {
                out.push(item?);
            }
        }
        Ok(out)
    }

    pub fn get_highlight(&self, id: &str) -> AppResult<Highlight> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, book_id, cfi_range, quote, chapter, color, style,
                    created_at, updated_at, deleted_at, device_id
             FROM highlights
             WHERE id = ?1 AND deleted_at IS NULL",
        )?;
        let mut rows = stmt.query([id])?;
        if let Some(row) = rows.next()? {
            Ok(map_highlight_row(row)?)
        } else {
            Err(AppError::NotFound(format!("Highlight {id}")))
        }
    }

    pub fn create_highlight(&self, input: CreateHighlightInput) -> AppResult<Highlight> {
        validate_highlight_style(&input.style)?;
        let id = Uuid::new_v4().to_string();
        let now = now_millis();
        let device_id = self.get_device_id()?;
        {
            let conn = self.lock_conn()?;
            conn.execute(
                "INSERT INTO highlights
                    (id, book_id, cfi_range, quote, chapter, color, style,
                     created_at, updated_at, deleted_at, device_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, NULL, ?10)",
                params![
                    id,
                    input.book_id,
                    input.cfi_range,
                    input.quote,
                    input.chapter,
                    input.color,
                    input.style,
                    now,
                    now,
                    device_id,
                ],
            )?;
        }
        self.get_highlight(&id)
    }

    pub fn update_highlight(&self, input: UpdateHighlightInput) -> AppResult<Highlight> {
        if let Some(ref style) = input.style {
            validate_highlight_style(style)?;
        }
        let now = now_millis();
        let device_id = self.get_device_id()?;
        {
            let conn = self.lock_conn()?;
            let changed = conn.execute(
                "UPDATE highlights
                 SET color = COALESCE(?1, color),
                     style = COALESCE(?2, style),
                     updated_at = ?3,
                     device_id = ?4
                 WHERE id = ?5 AND deleted_at IS NULL",
                params![input.color, input.style, now, device_id, input.id],
            )?;
            if changed == 0 {
                return Err(AppError::NotFound(format!("Highlight {}", input.id)));
            }
        }
        self.get_highlight(&input.id)
    }

    pub fn delete_highlight(&self, id: &str) -> AppResult<()> {
        let now = now_millis();
        let device_id = self.get_device_id()?;
        let conn = self.lock_conn()?;
        let changed = conn.execute(
            "UPDATE highlights
             SET deleted_at = ?1, updated_at = ?1, device_id = ?2
             WHERE id = ?3 AND deleted_at IS NULL",
            params![now, device_id, id],
        )?;
        if changed == 0 {
            return Err(AppError::NotFound(format!("Highlight {id}")));
        }
        Ok(())
    }

    pub fn list_books(&self) -> AppResult<Vec<Book>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT b.id, b.hash, b.title, b.author, b.language, b.cover_path, b.file_path,
                    b.added_at, b.last_opened_at, b.status,
                    COALESCE(p.percent, 0.0), p.cfi
             FROM books b
             LEFT JOIN progress p ON p.book_id = b.id
             ORDER BY COALESCE(b.last_opened_at, b.added_at) DESC",
        )?;
        let rows = stmt.query_map([], map_book_row)?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item?);
        }
        Ok(out)
    }

    pub fn get_book(&self, book_id: &str) -> AppResult<Book> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT b.id, b.hash, b.title, b.author, b.language, b.cover_path, b.file_path,
                    b.added_at, b.last_opened_at, b.status,
                    COALESCE(p.percent, 0.0), p.cfi
             FROM books b
             LEFT JOIN progress p ON p.book_id = b.id
             WHERE b.id = ?1",
        )?;
        let mut rows = stmt.query([book_id])?;
        if let Some(row) = rows.next()? {
            Ok(map_book_row(row)?)
        } else {
            Err(AppError::NotFound(format!("Book {book_id}")))
        }
    }

    pub fn book_exists_by_hash(&self, hash: &str) -> AppResult<bool> {
        let conn = self.lock_conn()?;
        let exists: i64 = conn.query_row(
            "SELECT COUNT(1) FROM books WHERE hash = ?1",
            [hash],
            |row| row.get(0),
        )?;
        Ok(exists > 0)
    }

    pub fn insert_book(&self, new_book: NewBook) -> AppResult<Book> {
        let id = Uuid::new_v4().to_string();
        let now = now_millis();
        {
            let conn = self.lock_conn()?;
            conn.execute(
                "INSERT INTO books (id, hash, title, author, language, cover_path, file_path, added_at, status)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'unread')",
                params![
                    id,
                    new_book.hash,
                    new_book.title,
                    new_book.author,
                    new_book.language,
                    new_book.cover_path,
                    new_book.file_path,
                    now,
                ],
            )?;
        }
        self.get_book(&id)
    }

    pub fn delete_book(&self, book_id: &str) -> AppResult<Book> {
        let book = self.get_book(book_id)?;
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM books WHERE id = ?1", [book_id])?;
        Ok(book)
    }

    pub fn update_book_status(&self, book_id: &str, status: &str) -> AppResult<()> {
        if !matches!(status, "unread" | "reading" | "finished") {
            return Err(AppError::InvalidInput(format!("Invalid status: {status}")));
        }
        let conn = self.lock_conn()?;
        let changed = conn.execute(
            "UPDATE books SET status = ?1 WHERE id = ?2",
            params![status, book_id],
        )?;
        if changed == 0 {
            return Err(AppError::NotFound(format!("Book {book_id}")));
        }
        Ok(())
    }

    pub fn mark_book_opened(&self, book_id: &str) -> AppResult<()> {
        let now = now_millis();
        let conn = self.lock_conn()?;
        conn.execute(
            "UPDATE books
             SET last_opened_at = ?1,
                 status = CASE WHEN status = 'unread' THEN 'reading' ELSE status END
             WHERE id = ?2",
            params![now, book_id],
        )?;
        Ok(())
    }

    pub fn get_progress(&self, book_id: &str) -> AppResult<Option<ReadingProgress>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT book_id, cfi, percent, updated_at, device_id
             FROM progress WHERE book_id = ?1",
        )?;
        let mut rows = stmt.query([book_id])?;
        if let Some(row) = rows.next()? {
            Ok(Some(ReadingProgress {
                book_id: row.get(0)?,
                cfi: row.get(1)?,
                percent: row.get(2)?,
                updated_at: row.get(3)?,
                device_id: row.get(4)?,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn save_progress(
        &self,
        book_id: &str,
        cfi: Option<&str>,
        percent: f64,
    ) -> AppResult<ReadingProgress> {
        let clamped = percent.clamp(0.0, 1.0);
        let now = now_millis();
        let device_id = self.get_device_id()?;
        let conn = self.lock_conn()?;

        conn.execute(
            "INSERT INTO progress (book_id, cfi, percent, updated_at, device_id)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(book_id) DO UPDATE SET
               cfi = excluded.cfi,
               percent = excluded.percent,
               updated_at = excluded.updated_at,
               device_id = excluded.device_id",
            params![book_id, cfi, clamped, now, device_id],
        )?;

        let new_status = if clamped >= 0.99 {
            "finished"
        } else {
            "reading"
        };
        conn.execute(
            "UPDATE books
             SET last_opened_at = ?1,
                 status = CASE
                   WHEN ?2 = 'finished' THEN 'finished'
                   WHEN status = 'unread' THEN 'reading'
                   ELSE status
                 END
             WHERE id = ?3",
            params![now, new_status, book_id],
        )?;

        Ok(ReadingProgress {
            book_id: book_id.to_string(),
            cfi: cfi.map(|s| s.to_string()),
            percent: clamped,
            updated_at: now,
            device_id: Some(device_id),
        })
    }
}

fn validate_highlight_style(style: &str) -> AppResult<()> {
    if matches!(style, "highlight" | "underline" | "squiggly") {
        Ok(())
    } else {
        Err(AppError::InvalidInput(format!(
            "Invalid highlight style: {style}"
        )))
    }
}

fn map_highlight_row(row: &Row<'_>) -> rusqlite::Result<Highlight> {
    Ok(Highlight {
        id: row.get(0)?,
        book_id: row.get(1)?,
        cfi_range: row.get(2)?,
        quote: row.get(3)?,
        chapter: row.get(4)?,
        color: row.get(5)?,
        style: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
        deleted_at: row.get(9)?,
        device_id: row.get(10)?,
    })
}

fn map_book_row(row: &Row<'_>) -> rusqlite::Result<Book> {
    Ok(Book {
        id: row.get(0)?,
        hash: row.get(1)?,
        title: row.get(2)?,
        author: row.get(3)?,
        language: row.get(4)?,
        cover_path: row.get(5)?,
        file_path: row.get(6)?,
        added_at: row.get(7)?,
        last_opened_at: row.get(8)?,
        status: row.get(9)?,
        progress_percent: row.get(10)?,
        last_cfi: row.get(11)?,
    })
}

fn ensure_device_id(conn: &Connection) -> AppResult<()> {
    let existing: Option<String> = conn
        .query_row(
            "SELECT value FROM app_meta WHERE key = 'device_id'",
            [],
            |row| row.get(0),
        )
        .ok();
    if existing.is_none() {
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO app_meta (key, value) VALUES ('device_id', ?1)",
            [id],
        )?;
    }
    Ok(())
}

pub fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_and_seed_data_work() {
        let db = Database::open_in_memory().expect("open in-memory db");
        assert_eq!(db.get_schema_version().unwrap(), migrations::LATEST_SCHEMA_VERSION);
        assert!(!db.get_device_id().unwrap().is_empty());

        let colors = db.get_color_labels().unwrap();
        assert_eq!(colors.len(), 6);
        assert_eq!(colors[0].color, "yellow");

        let books = db.list_books().unwrap();
        assert!(books.is_empty());
    }

    #[test]
    fn settings_roundtrip_works() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let entry = db.set_setting("theme", "dark").unwrap();
        assert_eq!(entry.key, "theme");
        assert_eq!(entry.value, "dark");

        let all = db.get_settings().unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].value, "dark");

        db.set_setting("theme", "light").unwrap();
        let all = db.get_settings().unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].value, "light");
    }

    #[test]
    fn book_and_progress_lifecycle_works() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let book = db
            .insert_book(NewBook {
                hash: "abc123".into(),
                title: Some("Test Book".into()),
                author: Some("Author".into()),
                language: Some("vi".into()),
                cover_path: None,
                file_path: "/tmp/test.epub".into(),
            })
            .unwrap();

        assert_eq!(book.status, "unread");
        assert_eq!(book.progress_percent, 0.0);
        assert!(db.book_exists_by_hash("abc123").unwrap());

        let saved = db
            .save_progress(&book.id, Some("epubcfi(/6/4!/4/2:0)"), 0.42)
            .unwrap();
        assert_eq!(saved.cfi.as_deref(), Some("epubcfi(/6/4!/4/2:0)"));
        assert!((saved.percent - 0.42).abs() < 1e-6);

        let reloaded = db.get_book(&book.id).unwrap();
        assert_eq!(reloaded.status, "reading");
        assert!((reloaded.progress_percent - 0.42).abs() < 1e-6);
        assert_eq!(reloaded.last_cfi.as_deref(), Some("epubcfi(/6/4!/4/2:0)"));

        db.save_progress(&book.id, Some("epubcfi(/6/10!/4/2:0)"), 0.995)
            .unwrap();
        assert_eq!(db.get_book(&book.id).unwrap().status, "finished");

        db.delete_book(&book.id).unwrap();
        assert!(db.list_books().unwrap().is_empty());
    }

    #[test]
    fn highlights_and_color_labels_crud_works() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let book = db
            .insert_book(NewBook {
                hash: "hl_book_hash".into(),
                title: Some("Highlight Book".into()),
                author: None,
                language: None,
                cover_path: None,
                file_path: "/tmp/hl.epub".into(),
            })
            .unwrap();

        let created = db
            .create_highlight(CreateHighlightInput {
                book_id: book.id.clone(),
                cfi_range: "epubcfi(/6/4!/4/2,/1:0,/1:12)".into(),
                quote: Some("Hello world".into()),
                chapter: Some("Chương 1".into()),
                color: "yellow".into(),
                style: "highlight".into(),
            })
            .unwrap();

        assert_eq!(created.color, "yellow");
        assert_eq!(created.style, "highlight");
        assert!(created.deleted_at.is_none());

        let by_book = db.list_highlights(Some(&book.id)).unwrap();
        assert_eq!(by_book.len(), 1);

        let updated = db
            .update_highlight(UpdateHighlightInput {
                id: created.id.clone(),
                color: Some("pink".into()),
                style: Some("squiggly".into()),
            })
            .unwrap();
        assert_eq!(updated.color, "pink");
        assert_eq!(updated.style, "squiggly");

        db.delete_highlight(&created.id).unwrap();
        assert!(db.list_highlights(Some(&book.id)).unwrap().is_empty());
        assert!(db.list_highlights(None).unwrap().is_empty());

        let updated_label = db
            .update_color_label("yellow", "Định nghĩa", None)
            .unwrap();
        assert_eq!(updated_label.label, "Định nghĩa");
    }
}

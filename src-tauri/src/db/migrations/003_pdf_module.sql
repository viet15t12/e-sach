-- Migration 003: Independent PDF Virtual Folders, Reader & Basic Edit
-- Không sửa đổi bất kỳ bảng nào của phân hệ EPUB. Toàn bộ idempotent (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS pdf_folders (
  id TEXT PRIMARY KEY,              -- UUID
  name TEXT NOT NULL,
  parent_id TEXT,                   -- NULL = thư mục gốc
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (parent_id) REFERENCES pdf_folders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdf_documents (
  id TEXT PRIMARY KEY,              -- UUID
  hash TEXT UNIQUE NOT NULL,        -- SHA-256 của file PDF
  folder_id TEXT,                   -- NULL = Chưa phân loại (Root)
  title TEXT NOT NULL,
  author TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  file_size INTEGER NOT NULL DEFAULT 0,
  storage_mode TEXT NOT NULL DEFAULT 'vault' CHECK (storage_mode IN ('vault', 'link')),
  file_path TEXT NOT NULL,          -- Đường dẫn trong pdf_vault hoặc đường dẫn gốc
  thumb_path TEXT,                  -- Ảnh thumbnail trang 1 đã cache
  is_favorite INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'reading', 'finished')),
  added_at INTEGER NOT NULL,
  last_opened_at INTEGER,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (folder_id) REFERENCES pdf_folders(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS pdf_progress (
  doc_id TEXT PRIMARY KEY,
  page INTEGER NOT NULL DEFAULT 1,
  scroll_ratio REAL NOT NULL DEFAULT 0,
  zoom REAL NOT NULL DEFAULT 1.0,
  view_mode TEXT NOT NULL DEFAULT 'continuous', -- continuous | single | double
  updated_at INTEGER NOT NULL,
  device_id TEXT,
  FOREIGN KEY (doc_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdf_annotations (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  page INTEGER NOT NULL,            -- 1-based page number
  type TEXT NOT NULL CHECK (
    type IN ('highlight', 'underline', 'strikeout', 'note', 'textbox', 'ink', 'shape', 'image')
  ),
  color TEXT NOT NULL DEFAULT '#FDE047',
  opacity REAL NOT NULL DEFAULT 0.4,
  payload_json TEXT NOT NULL,       -- Tọa độ chuẩn hoá 0..1 (rects, points, bbox, fontSize...)
  quote TEXT,                       -- Đoạn text trích dẫn (nếu bôi đen)
  body_md TEXT NOT NULL DEFAULT '', -- Nội dung ghi chú / nội dung textbox
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (doc_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pdf_bookmarks (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  page INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (doc_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pdf_folders_parent ON pdf_folders(parent_id);
CREATE INDEX IF NOT EXISTS idx_pdf_documents_folder ON pdf_documents(folder_id);
CREATE INDEX IF NOT EXISTS idx_pdf_documents_last_opened ON pdf_documents(last_opened_at);
CREATE INDEX IF NOT EXISTS idx_pdf_annotations_doc_page ON pdf_annotations(doc_id, page);
CREATE INDEX IF NOT EXISTS idx_pdf_bookmarks_doc ON pdf_bookmarks(doc_id);

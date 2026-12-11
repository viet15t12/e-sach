-- Initial schema for E-Sách (v1)

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  hash TEXT UNIQUE NOT NULL,
  title TEXT,
  author TEXT,
  language TEXT,
  cover_path TEXT,
  file_path TEXT,
  added_at INTEGER NOT NULL,
  last_opened_at INTEGER,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'reading', 'finished'))
);

CREATE TABLE IF NOT EXISTS progress (
  book_id TEXT PRIMARY KEY,
  cfi TEXT,
  percent REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  device_id TEXT,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS highlights (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  cfi_range TEXT NOT NULL,
  quote TEXT,
  chapter TEXT,
  color TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT 'highlight',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('highlight_note', 'bookmark', 'book', 'chapter')),
  highlight_id TEXT,
  cfi TEXT,
  chapter TEXT,
  title TEXT,
  body_md TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  device_id TEXT,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS item_tags (
  item_id TEXT NOT NULL,
  item_type TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  PRIMARY KEY (item_id, item_type, tag_id),
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS color_labels (
  color TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  hex TEXT NOT NULL,
  sort INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_highlights_book_id ON highlights(book_id);
CREATE INDEX IF NOT EXISTS idx_notes_book_id ON notes(book_id);
CREATE INDEX IF NOT EXISTS idx_notes_highlight_id ON notes(highlight_id);
CREATE INDEX IF NOT EXISTS idx_item_tags_tag_id ON item_tags(tag_id);

INSERT OR IGNORE INTO color_labels (color, label, hex, sort) VALUES
  ('yellow', 'Quan trọng', '#FDE047', 1),
  ('green', 'Ví dụ', '#86EFAC', 2),
  ('blue', 'Tham khảo', '#93C5FD', 3),
  ('pink', 'Chưa hiểu', '#F9A8D4', 4),
  ('orange', 'Cần xem lại', '#FDBA74', 5),
  ('purple', 'Ý tưởng', '#D8B4FE', 6);


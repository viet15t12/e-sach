import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";

export interface AppInfo {
  appName: string;
  version: string;
  deviceId: string;
  schemaVersion: number;
  dbPath: string;
}

export type BookStatus = "unread" | "reading" | "finished";

export interface Book {
  id: string;
  hash: string;
  title: string | null;
  author: string | null;
  language: string | null;
  coverPath: string | null;
  filePath: string | null;
  addedAt: number;
  lastOpenedAt: number | null;
  status: BookStatus;
  progressPercent: number;
  lastCfi: string | null;
}

export interface ReadingProgress {
  bookId: string;
  cfi: string | null;
  percent: number;
  updatedAt: number;
  deviceId: string | null;
}

export interface ImportResult {
  added: Book[];
  skipped: number;
  errors: string[];
}

export interface ColorLabel {
  color: string;
  label: string;
  hex: string;
  sort: number;
}

export type HighlightStyle = "highlight" | "underline" | "squiggly";

export interface Highlight {
  id: string;
  bookId: string;
  cfiRange: string;
  quote: string | null;
  chapter: string | null;
  color: string;
  style: HighlightStyle;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  deviceId: string | null;
}

export interface CreateHighlightInput {
  bookId: string;
  cfiRange: string;
  quote?: string | null;
  chapter?: string | null;
  color: string;
  style: HighlightStyle;
}

export interface UpdateHighlightInput {
  id: string;
  color?: string;
  style?: HighlightStyle;
}

export interface SettingEntry {
  key: string;
  value: string;
  updatedAt: number;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function resolveCoverUrl(coverPath: string | null): string | null {
  if (!coverPath) return null;
  if (!isTauriRuntime()) return coverPath;
  return convertFileSrc(coverPath);
}

/**
 * Single gateway between the React frontend and the Rust/Tauri backend.
 * Components and stores must call `api.*` rather than `invoke()` directly.
 */
export const api = {
  getAppInfo: (): Promise<AppInfo> => invoke<AppInfo>("get_app_info"),
  getSettings: (): Promise<SettingEntry[]> => invoke<SettingEntry[]>("get_settings"),
  setSetting: (key: string, value: string): Promise<SettingEntry> =>
    invoke<SettingEntry>("set_setting", { key, value }),
  getColorLabels: (): Promise<ColorLabel[]> => invoke<ColorLabel[]>("get_color_labels"),
  updateColorLabel: (color: string, label: string, hex?: string): Promise<ColorLabel> =>
    invoke<ColorLabel>("update_color_label", { color, label, hex: hex ?? null }),

  // Highlights
  listHighlights: (bookId?: string): Promise<Highlight[]> =>
    invoke<Highlight[]>("list_highlights", { bookId: bookId ?? null }),
  createHighlight: (input: CreateHighlightInput): Promise<Highlight> =>
    invoke<Highlight>("create_highlight", { input }),
  updateHighlight: (input: UpdateHighlightInput): Promise<Highlight> =>
    invoke<Highlight>("update_highlight", { input }),
  deleteHighlight: (id: string): Promise<void> => invoke<void>("delete_highlight", { id }),

  // Library
  listBooks: (): Promise<Book[]> => invoke<Book[]>("list_books"),
  getBook: (bookId: string): Promise<Book> => invoke<Book>("get_book", { bookId }),
  importBooks: (paths: string[]): Promise<ImportResult> =>
    invoke<ImportResult>("import_books", { paths }),
  deleteBook: (bookId: string): Promise<void> => invoke<void>("delete_book", { bookId }),
  updateBookStatus: (bookId: string, status: BookStatus): Promise<void> =>
    invoke<void>("update_book_status", { bookId, status }),
  markBookOpened: (bookId: string): Promise<void> =>
    invoke<void>("mark_book_opened", { bookId }),

  // Progress
  getProgress: (bookId: string): Promise<ReadingProgress | null> =>
    invoke<ReadingProgress | null>("get_progress", { bookId }),
  saveProgress: (
    bookId: string,
    cfi: string | null,
    percent: number,
  ): Promise<ReadingProgress> =>
    invoke<ReadingProgress>("save_progress", { bookId, cfi, percent }),

  // Binary EPUB loading (Tauri 2 IPC raw bytes)
  readBookFile: async (bookId: string): Promise<Uint8Array> => {
    const data = await invoke<ArrayBuffer | number[]>("read_book_file", { bookId });
    return data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data);
  },

  // Native dialogs
  pickEpubFiles: async (): Promise<string[]> => {
    const selected = await openDialog({
      multiple: true,
      filters: [{ name: "EPUB", extensions: ["epub"] }],
    });
    if (!selected) return [];
    return Array.isArray(selected) ? selected : [selected];
  },
  pickFolder: async (): Promise<string[]> => {
    const selected = await openDialog({
      directory: true,
      multiple: false,
    });
    if (!selected) return [];
    return Array.isArray(selected) ? selected : [selected];
  },
};

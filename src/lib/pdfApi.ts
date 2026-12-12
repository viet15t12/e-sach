// API riêng cho phân hệ PDF — không dùng chung với src/lib/api.ts (EPUB).
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type PdfStorageMode = "vault" | "link";
export type PdfViewMode = "continuous" | "single" | "double";

export interface PdfDocument {
  id: string;
  hash: string;
  folderId: string | null;
  title: string;
  author: string | null;
  pageCount: number;
  fileSize: number;
  storageMode: PdfStorageMode;
  filePath: string;
  thumbPath: string | null;
  isFavorite: boolean;
  status: "unread" | "reading" | "finished";
  addedAt: number;
  lastOpenedAt: number | null;
}

export interface PdfProgress {
  docId: string;
  page: number;
  scrollRatio: number;
  zoom: number;
  viewMode: PdfViewMode;
}

export interface PdfDocumentDetail {
  doc: PdfDocument;
  progress: PdfProgress;
}

export interface PdfFolder {
  id: string;
  name: string;
  parentId: string | null;
  sort: number;
}

export interface ImportReport {
  added: PdfDocument[];
  duplicates: number;
  failed: { path: string; error: string }[];
}

/** URL để pdf.js tải file theo byte range qua custom protocol `esach-pdf`.
 *  Tauri tự chọn dạng đúng theo nền tảng:
 *  Linux/macOS `esach-pdf://localhost/doc/<id>`, Windows `http://esach-pdf.localhost/doc/<id>`. */
export function pdfDocUrl(docId: string): string {
  return convertFileSrc(`doc/${docId}`, "esach-pdf");
}

export const pdfApi = {
  importFiles: (paths: string[], folderId?: string | null, mode?: PdfStorageMode) =>
    invoke<ImportReport>("pdf_import_files", { paths, folderId: folderId ?? null, mode: mode ?? null }),

  listDocuments: (folderId?: string | null, query?: string) =>
    invoke<PdfDocument[]>("pdf_list_documents", { folderId: folderId ?? null, query: query ?? null }),

  getDocument: (id: string) => invoke<PdfDocumentDetail>("pdf_get_document", { id }),

  saveProgress: (progress: PdfProgress) => invoke<void>("pdf_save_progress", { progress }),

  listFolders: () => invoke<PdfFolder[]>("pdf_list_folders"),

  createFolder: (name: string, parentId?: string | null) =>
    invoke<PdfFolder>("pdf_create_folder", { name, parentId: parentId ?? null }),

  onImportProgress: (cb: (p: { done: number; total: number }) => void): Promise<UnlistenFn> =>
    listen<{ done: number; total: number }>("pdf://import-progress", (e) => cb(e.payload)),

  /** Kiểm tra protocol Range hoạt động đúng trên nền tảng hiện tại (rủi ro số 1 của P0):
   *  đầu file -> 206, hậu tố `bytes=-N` (nơi chứa xref) -> 206, vượt file -> 416. */
  async probeRange(docId: string): Promise<RangeProbe> {
    const url = pdfDocUrl(docId);
    const head = await fetch(url, { headers: { Range: "bytes=0-1023" } });
    const headBytes = (await head.arrayBuffer()).byteLength;
    const tail = await fetch(url, { headers: { Range: "bytes=-1024" } });
    const tailBytes = (await tail.arrayBuffer()).byteLength;
    const out = await fetch(url, { headers: { Range: "bytes=999999999999-" } });
    const total = Number(/\/(\d+)$/.exec(head.headers.get("Content-Range") ?? "")?.[1] ?? NaN);
    const magic = new TextDecoder().decode(
      new Uint8Array(await (await fetch(url, { headers: { Range: "bytes=0-4" } })).arrayBuffer()),
    );
    const ok =
      head.status === 206 &&
      headBytes === Math.min(1024, total) &&
      tail.status === 206 &&
      tailBytes === Math.min(1024, total) &&
      out.status === 416 &&
      magic === "%PDF-" &&
      head.headers.get("Accept-Ranges") === "bytes";
    return {
      ok,
      url,
      total,
      headStatus: head.status,
      tailStatus: tail.status,
      outOfRangeStatus: out.status,
      acceptRanges: head.headers.get("Accept-Ranges"),
      contentRange: head.headers.get("Content-Range"),
      magic,
    };
  },
};

export interface RangeProbe {
  ok: boolean;
  url: string;
  total: number;
  headStatus: number;
  tailStatus: number;
  outOfRangeStatus: number;
  acceptRanges: string | null;
  contentRange: string | null;
  magic: string;
}

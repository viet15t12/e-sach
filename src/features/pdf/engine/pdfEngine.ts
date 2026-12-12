// Lớp trừu tượng PdfEngineAdapter bọc pdfjs-dist (Web Worker + Range 206).
// Thiết kế theo spec mục 2.3 & 2.4 để có thể thay thế engine (vd: pdfium-render)
// trong tương lai mà không đổi UI hay CSDL.

import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

let workerReady = false;
export function ensurePdfWorker() {
  if (workerReady) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  workerReady = true;
}

export type PdfColorMode = "light" | "sepia" | "dark";

export interface PdfPageSize {
  width: number;
  height: number;
}

export interface PdfOutlineItem {
  id: string;
  title: string;
  page: number | null; // 1-based
  items: PdfOutlineItem[];
}

export interface PdfSearchMatch {
  page: number; // 1-based
  matchIndexInPage: number;
  snippet: string;
}

export class PdfPasswordError extends Error {
  code: "NEED_PASSWORD" | "INCORRECT_PASSWORD";
  constructor(code: "NEED_PASSWORD" | "INCORRECT_PASSWORD") {
    super(code === "INCORRECT_PASSWORD" ? "Mật khẩu không đúng" : "Tài liệu PDF yêu cầu mật khẩu");
    this.name = "PdfPasswordError";
    this.code = code;
  }
}

/** LRU Canvas Pool (spec mục 2.4): giới hạn số canvas đang giữ trong RAM,
 *  tự động giải phóng `canvas.width = 0` khi vượt ngưỡng để tránh rò rỉ bộ nhớ WebKitGTK. */
export class LruCanvasPool {
  private maxEntries: number;
  private entries = new Map<number, { canvas: HTMLCanvasElement; onEvict?: () => void }>();

  constructor(maxEntries = 9) {
    this.maxEntries = maxEntries;
  }

  touch(page: number, canvas: HTMLCanvasElement, onEvict?: () => void) {
    if (this.entries.has(page)) {
      this.entries.delete(page);
    }
    this.entries.set(page, { canvas, onEvict });
    this.evictIfNeeded();
  }

  release(page: number) {
    const entry = this.entries.get(page);
    if (!entry) return;
    entry.canvas.width = 0;
    entry.canvas.height = 0;
    this.entries.delete(page);
  }

  private evictIfNeeded() {
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const entry = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      if (entry) {
        entry.canvas.width = 0;
        entry.canvas.height = 0;
        entry.onEvict?.();
      }
    }
  }

  clear() {
    for (const entry of this.entries.values()) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
    this.entries.clear();
  }
}

export class PdfEngineAdapter {
  readonly numPages: number;
  private loadingTask: PDFDocumentLoadingTask;
  private doc: PDFDocumentProxy;
  private sizeCache = new Map<number, PdfPageSize>();
  private textCache = new Map<number, string>();
  private defaultSize: PdfPageSize;
  readonly canvasPool: LruCanvasPool;

  private constructor(
    loadingTask: PDFDocumentLoadingTask,
    doc: PDFDocumentProxy,
    defaultSize: PdfPageSize,
  ) {
    this.loadingTask = loadingTask;
    this.doc = doc;
    this.numPages = doc.numPages;
    this.defaultSize = defaultSize;
    this.sizeCache.set(1, defaultSize);
    this.canvasPool = new LruCanvasPool(9);
  }

  static async open(url: string, password?: string): Promise<PdfEngineAdapter> {
    ensurePdfWorker();
    const loadingTask = pdfjsLib.getDocument({
      url,
      password,
      disableAutoFetch: true,
      disableStream: false,
      rangeChunkSize: 65536,
    });

    try {
      const doc = await loadingTask.promise;
      let defaultSize: PdfPageSize = { width: 595, height: 842 }; // A4 fallback
      if (doc.numPages >= 1) {
        const p1 = await doc.getPage(1);
        const vp = p1.getViewport({ scale: 1 });
        defaultSize = { width: vp.width, height: vp.height };
      }
      return new PdfEngineAdapter(loadingTask, doc, defaultSize);
    } catch (err: unknown) {
      await loadingTask.destroy().catch(() => {});
      if (
        typeof err === "object" &&
        err !== null &&
        "name" in err &&
        (err as { name?: string }).name === "PasswordException"
      ) {
        const code = (err as { code?: number }).code;
        if (code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD) {
          throw new PdfPasswordError("INCORRECT_PASSWORD");
        }
        throw new PdfPasswordError("NEED_PASSWORD");
      }
      throw err;
    }
  }

  getDefaultPageSize(): PdfPageSize {
    return this.defaultSize;
  }

  async getPage(pageNumber: number): Promise<PDFPageProxy> {
    return this.doc.getPage(pageNumber);
  }

  async getPageSize(pageNumber: number): Promise<PdfPageSize> {
    const cached = this.sizeCache.get(pageNumber);
    if (cached) return cached;
    const page = await this.doc.getPage(pageNumber);
    const vp = page.getViewport({ scale: 1 });
    const size = { width: vp.width, height: vp.height };
    this.sizeCache.set(pageNumber, size);
    return size;
  }

  /** Đọc cây mục lục (Outline/TOC) và ánh xạ đích đến sang số trang 1-based. */
  async getOutline(): Promise<PdfOutlineItem[]> {
    const raw = await this.doc.getOutline();
    if (!raw || raw.length === 0) return [];

    let seq = 0;
    const resolveDestPage = async (dest: string | unknown[] | null | undefined): Promise<number | null> => {
      if (!dest) return null;
      try {
        const resolved = typeof dest === "string" ? await this.doc.getDestination(dest) : dest;
        if (!Array.isArray(resolved) || resolved.length === 0) return null;
        const ref = resolved[0];
        if (typeof ref === "number") return ref + 1;
        if (ref && typeof ref === "object") {
          const idx = await this.doc.getPageIndex(ref as Parameters<PDFDocumentProxy["getPageIndex"]>[0]);
          return idx + 1;
        }
      } catch {
        return null;
      }
      return null;
    };

    const walk = async (
      items: NonNullable<Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>>,
    ): Promise<PdfOutlineItem[]> => {
      const out: PdfOutlineItem[] = [];
      for (const item of items) {
        const id = `toc-${++seq}`;
        const page = await resolveDestPage(item.dest as string | unknown[] | null);
        const children = item.items?.length ? await walk(item.items) : [];
        out.push({
          id,
          title: item.title?.trim() || "(Không tiêu đề)",
          page,
          items: children,
        });
      }
      return out;
    };

    return walk(raw);
  }

  /** Trích xuất văn bản của 1 trang (có cache) phục vụ tìm kiếm toàn văn Ctrl+F. */
  async getPageText(pageNumber: number): Promise<string> {
    const cached = this.textCache.get(pageNumber);
    if (cached !== undefined) return cached;
    const page = await this.doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    this.textCache.set(pageNumber, text);
    return text;
  }

  /** Tìm kiếm toàn văn chạy nền từng trang, có thể huỷ qua AbortSignal để không đơ UI. */
  async searchText(
    rawQuery: string,
    onUpdate: (matches: PdfSearchMatch[], scannedPages: number) => void,
    signal: AbortSignal,
  ): Promise<PdfSearchMatch[]> {
    const q = rawQuery.trim().toLowerCase();
    if (!q) {
      onUpdate([], this.numPages);
      return [];
    }

    const matches: PdfSearchMatch[] = [];
    for (let page = 1; page <= this.numPages; page++) {
      if (signal.aborted) return matches;
      const text = await this.getPageText(page);
      if (signal.aborted) return matches;

      const lower = text.toLowerCase();
      let idx = lower.indexOf(q);
      let matchIndexInPage = 0;
      while (idx !== -1) {
        const start = Math.max(0, idx - 32);
        const end = Math.min(text.length, idx + q.length + 48);
        const snippet =
          (start > 0 ? "…" : "") + text.slice(start, end).trim() + (end < text.length ? "…" : "");
        matches.push({ page, matchIndexInPage, snippet });
        matchIndexInPage += 1;
        idx = lower.indexOf(q, idx + q.length);
      }

      // Đẩy kết quả theo lô mỗi 5 trang hoặc ngay khi có khớp để UI phản hồi tức thì
      if (matchIndexInPage > 0 || page % 5 === 0 || page === this.numPages) {
        onUpdate([...matches], page);
      }

      // Nhường main thread giữa các trang để cuộn/gõ phím vẫn mượt 60fps
      if (page % 3 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    return matches;
  }

  async destroy() {
    this.canvasPool.clear();
    this.sizeCache.clear();
    this.textCache.clear();
    await this.doc.cleanup().catch(() => {});
    await this.loadingTask.destroy().catch(() => {});
  }
}

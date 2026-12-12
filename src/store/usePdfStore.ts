// State độc lập cho phân hệ PDF — không đụng useAppStore (EPUB).
import { create } from "zustand";
import {
  pdfApi,
  type PdfDocument,
  type PdfFolder,
  type PdfStorageMode,
  type RangeProbe,
} from "../lib/pdfApi";

interface PdfState {
  folders: PdfFolder[];
  documents: PdfDocument[];
  activeFolderId: string | null; // null = Tất cả tài liệu
  query: string;
  loading: boolean;
  importProgress: { done: number; total: number } | null;
  lastImportMessage: string | null;
  probe: RangeProbe | null;
  error: string | null;

  refresh: () => Promise<void>;
  setActiveFolder: (id: string | null) => Promise<void>;
  setQuery: (q: string) => Promise<void>;
  createFolder: (name: string) => Promise<void>;
  importPaths: (paths: string[], mode?: PdfStorageMode) => Promise<void>;
  runProbe: (docId: string) => Promise<void>;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const usePdfStore = create<PdfState>((set, get) => ({
  folders: [],
  documents: [],
  activeFolderId: null,
  query: "",
  loading: false,
  importProgress: null,
  lastImportMessage: null,
  probe: null,
  error: null,

  async refresh() {
    const { activeFolderId, query } = get();
    set({ loading: true, error: null });
    try {
      const [folders, documents] = await Promise.all([
        pdfApi.listFolders(),
        pdfApi.listDocuments(activeFolderId, query),
      ]);
      set({ folders, documents, loading: false });
    } catch (e) {
      set({ loading: false, error: msg(e) });
    }
  },

  async setActiveFolder(id) {
    set({ activeFolderId: id });
    await get().refresh();
  },

  async setQuery(q) {
    set({ query: q });
    await get().refresh();
  },

  async createFolder(name) {
    try {
      await pdfApi.createFolder(name, get().activeFolderId);
      await get().refresh();
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async importPaths(paths, mode) {
    if (paths.length === 0) return;
    set({ importProgress: { done: 0, total: paths.length }, lastImportMessage: null, error: null });
    const unlisten = await pdfApi.onImportProgress((p) => set({ importProgress: p }));
    try {
      const r = await pdfApi.importFiles(paths, get().activeFolderId, mode);
      set({
        lastImportMessage:
          `Đã thêm ${r.added.length}, trùng ${r.duplicates}` +
          (r.failed.length ? `, lỗi ${r.failed.length}` : ""),
      });
      if (r.failed.length) set({ error: r.failed.map((f) => `${f.path}: ${f.error}`).join("\n") });
    } catch (e) {
      set({ error: msg(e) });
    } finally {
      unlisten();
      set({ importProgress: null });
      await get().refresh();
    }
  },

  async runProbe(docId) {
    try {
      set({ probe: await pdfApi.probeRange(docId), error: null });
    } catch (e) {
      set({ error: `Probe Range thất bại: ${msg(e)}` });
    }
  },
}));

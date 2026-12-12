// State độc lập cho phân hệ PDF — không đụng useAppStore (EPUB).
import { create } from "zustand";
import {
  pdfApi,
  type PdfDocument,
  type PdfFolder,
  type PdfStorageMode,
  type RangeProbe,
} from "@/lib/pdfApi";
import { enqueuePdfThumbnail, resetThumbnailFailure } from "@/features/pdf/engine/pdfThumbnail";

export type PdfNavView = "all" | "recent" | "favorites" | "uncategorized" | "folder";
export type PdfSortKey = "recent" | "title" | "added" | "size";
export type PdfLibraryLayout = "grid" | "list";

function loadPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    if (v && allowed.includes(v)) return v;
  } catch {
    // ignore
  }
  return fallback;
}

function savePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

interface PdfStoreState {
  folders: PdfFolder[];
  documents: PdfDocument[];
  activeDocId: string | null;
  activeView: PdfNavView;
  activeFolderId: string | null;
  query: string;
  sortBy: PdfSortKey;
  layout: PdfLibraryLayout;
  storageMode: PdfStorageMode;
  loading: boolean;
  importProgress: { done: number; total: number } | null;
  lastImportMessage: string | null;
  probe: RangeProbe | null;
  error: string | null;

  refresh: () => Promise<void>;
  openDocument: (id: string) => void;
  closeDocument: () => Promise<void>;
  setSpecialView: (view: Exclude<PdfNavView, "folder">) => void;
  setActiveFolder: (id: string | null) => void;
  setQuery: (q: string) => void;
  setSortBy: (sort: PdfSortKey) => void;
  setLayout: (layout: PdfLibraryLayout) => void;
  setStorageMode: (mode: PdfStorageMode) => void;

  createFolder: (name: string, parentId?: string | null) => Promise<PdfFolder | null>;
  renameFolder: (id: string, name: string) => Promise<void>;
  moveFolder: (id: string, parentId: string | null) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;

  importPaths: (paths: string[], targetFolderId?: string | null, mode?: PdfStorageMode) => Promise<void>;
  renameDocument: (id: string, title: string) => Promise<void>;
  moveDocument: (id: string, folderId: string | null) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  relinkDocument: (id: string, newPath: string) => Promise<void>;

  scheduleMissingThumbnails: () => void;
  runProbe: (docId: string) => Promise<void>;
  clearProbe: () => void;
  clearError: () => void;
  clearImportMessage: () => void;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const usePdfStore = create<PdfStoreState>((set, get) => ({
  folders: [],
  documents: [],
  activeDocId: null,
  activeView: "all",
  activeFolderId: null,
  query: "",
  sortBy: loadPref("esach_pdf_sort", ["recent", "title", "added", "size"] as const, "recent"),
  layout: loadPref("esach_pdf_layout", ["grid", "list"] as const, "grid"),
  storageMode: loadPref("esach_pdf_storage_mode", ["vault", "link"] as const, "vault"),
  loading: false,
  importProgress: null,
  lastImportMessage: null,
  probe: null,
  error: null,

  async refresh() {
    set({ loading: true, error: null });
    try {
      const [folders, documents] = await Promise.all([
        pdfApi.listFolders(),
        pdfApi.listDocuments(null, ""),
      ]);
      set({ folders, documents, loading: false });
    } catch (e) {
      set({ loading: false, error: msg(e) });
    }
  },

  openDocument(id) {
    set({ activeDocId: id });
  },

  async closeDocument() {
    set({ activeDocId: null });
    await get().refresh();
  },

  setSpecialView(view) {
    set({ activeView: view, activeFolderId: null });
  },

  setActiveFolder(id) {
    if (id === null) {
      set({ activeView: "all", activeFolderId: null });
    } else {
      set({ activeView: "folder", activeFolderId: id });
    }
  },

  setQuery(query) {
    set({ query });
  },

  setSortBy(sortBy) {
    savePref("esach_pdf_sort", sortBy);
    set({ sortBy });
  },

  setLayout(layout) {
    savePref("esach_pdf_layout", layout);
    set({ layout });
  },

  setStorageMode(storageMode) {
    savePref("esach_pdf_storage_mode", storageMode);
    set({ storageMode });
  },

  async createFolder(name, parentId) {
    try {
      const effectiveParent =
        parentId !== undefined
          ? parentId
          : get().activeView === "folder"
            ? get().activeFolderId
            : null;
      const created = await pdfApi.createFolder(name, effectiveParent);
      const folders = await pdfApi.listFolders();
      set({ folders, error: null });
      return created;
    } catch (e) {
      set({ error: msg(e) });
      return null;
    }
  },

  async renameFolder(id, name) {
    try {
      await pdfApi.renameFolder(id, name);
      const folders = await pdfApi.listFolders();
      set({ folders, error: null });
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async moveFolder(id, parentId) {
    try {
      await pdfApi.moveFolder(id, parentId);
      const folders = await pdfApi.listFolders();
      set({ folders, error: null });
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async deleteFolder(id) {
    try {
      await pdfApi.deleteFolder(id);
      const wasActive = get().activeFolderId === id;
      const [folders, documents] = await Promise.all([
        pdfApi.listFolders(),
        pdfApi.listDocuments(null, ""),
      ]);
      set({
        folders,
        documents,
        activeView: wasActive ? "all" : get().activeView,
        activeFolderId: wasActive ? null : get().activeFolderId,
        error: null,
      });
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async importPaths(paths, targetFolderId, mode) {
    if (paths.length === 0) return;
    const effectiveFolderId =
      targetFolderId !== undefined
        ? targetFolderId
        : get().activeView === "folder"
          ? get().activeFolderId
          : null;
    const effectiveMode = mode ?? get().storageMode;

    set({
      importProgress: { done: 0, total: paths.length },
      lastImportMessage: null,
      error: null,
    });
    const unlisten = await pdfApi.onImportProgress((p) => set({ importProgress: p }));
    try {
      const r = await pdfApi.importFiles(paths, effectiveFolderId, effectiveMode);
      const totalProcessed = r.added.length + r.duplicates + r.failed.length;
      set({
        lastImportMessage:
          totalProcessed === 0
            ? "Không tìm thấy file .pdf nào."
            : `Đã thêm ${r.added.length} PDF` +
              (r.duplicates ? `, bỏ qua ${r.duplicates} trùng lặp` : "") +
              (r.failed.length ? `, lỗi ${r.failed.length}` : ""),
      });
      if (r.failed.length) {
        set({ error: r.failed.map((f) => `${f.path}: ${f.error}`).join("\n") });
      }
    } catch (e) {
      set({ error: msg(e) });
    } finally {
      unlisten();
      set({ importProgress: null });
      await get().refresh();
    }
  },

  async renameDocument(id, title) {
    try {
      const updated = await pdfApi.renameDocument(id, title);
      set((s) => ({
        documents: s.documents.map((d) => (d.id === id ? updated : d)),
        error: null,
      }));
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async moveDocument(id, folderId) {
    try {
      const updated = await pdfApi.moveDocument(id, folderId);
      set((s) => ({
        documents: s.documents.map((d) => (d.id === id ? updated : d)),
        error: null,
      }));
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async toggleFavorite(id) {
    try {
      const isFavorite = await pdfApi.toggleFavorite(id);
      set((s) => ({
        documents: s.documents.map((d) => (d.id === id ? { ...d, isFavorite } : d)),
        error: null,
      }));
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async deleteDocument(id) {
    try {
      await pdfApi.deleteDocument(id);
      set((s) => ({
        documents: s.documents.filter((d) => d.id !== id),
        error: null,
      }));
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  async relinkDocument(id, newPath) {
    try {
      const updated = await pdfApi.relinkDocument(id, newPath);
      resetThumbnailFailure(id);
      set((s) => ({
        documents: s.documents.map((d) => (d.id === id ? updated : d)),
        error: null,
      }));
    } catch (e) {
      set({ error: msg(e) });
    }
  },

  scheduleMissingThumbnails() {
    const docs = get().documents;
    for (const d of docs) {
      if (!d.thumbPath && d.fileExists) {
        enqueuePdfThumbnail(d.id, (thumbPath) => {
          set((s) => ({
            documents: s.documents.map((item) =>
              item.id === d.id ? { ...item, thumbPath } : item,
            ),
          }));
        });
      }
    }
  },

  async runProbe(docId) {
    try {
      set({ probe: await pdfApi.probeRange(docId), error: null });
    } catch (e) {
      set({ error: `Probe Range thất bại: ${msg(e)}` });
    }
  },

  clearProbe: () => set({ probe: null }),
  clearError: () => set({ error: null }),
  clearImportMessage: () => set({ lastImportMessage: null }),
}));

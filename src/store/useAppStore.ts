import { create } from "zustand";
import {
  api,
  isTauriRuntime,
  type AppInfo,
  type Book,
  type BookStatus,
  type ColorLabel,
  type CreateHighlightInput,
  type Highlight,
  type ImportResult,
  type UpdateHighlightInput,
} from "@/lib/api";

export type NavSection = "library" | "notes" | "settings";
export type ThemeMode = "light" | "dark";
export type ReaderTheme = "light" | "dark" | "sepia";
export type ReaderFlow = "paginated" | "scrolled";
export type ReaderFontFamily = "serif" | "sans" | "mono" | "system";
export type ReaderTextAlign = "left" | "justify";

export interface ReaderSettings {
  theme: ReaderTheme;
  flow: ReaderFlow;
  columns: 1 | 2;
  fontFamily: ReaderFontFamily;
  fontSize: number; // px
  lineHeight: number;
  margin: number; // px
  maxWidth: number; // px
  textAlign: ReaderTextAlign;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: "light",
  flow: "paginated",
  columns: 1,
  fontFamily: "serif",
  fontSize: 18,
  lineHeight: 1.65,
  margin: 48,
  maxWidth: 740,
  textAlign: "left",
};

interface AppState {
  activeSection: NavSection;
  activeBookId: string | null;
  pendingJumpCfi: string | null;
  theme: ThemeMode;
  readerSettings: ReaderSettings;
  appInfo: AppInfo | null;
  books: Book[];
  colorLabels: ColorLabel[];
  highlights: Highlight[];
  loading: boolean;
  importing: boolean;
  error: string | null;

  setActiveSection: (section: NavSection) => void;
  setTheme: (theme: ThemeMode) => Promise<void>;
  updateReaderSettings: (patch: Partial<ReaderSettings>) => Promise<void>;
  bootstrap: () => Promise<void>;
  refreshBooks: () => Promise<void>;
  importPaths: (paths: string[]) => Promise<ImportResult | null>;
  deleteBook: (bookId: string) => Promise<void>;
  updateBookStatus: (bookId: string, status: BookStatus) => Promise<void>;
  openBook: (bookId: string, jumpCfi?: string | null) => Promise<void>;
  consumePendingJumpCfi: () => string | null;
  closeBook: () => Promise<void>;
  updateBookProgressLocal: (bookId: string, cfi: string | null, percent: number) => void;
  refreshHighlights: () => Promise<void>;
  createHighlight: (input: CreateHighlightInput) => Promise<Highlight | null>;
  updateHighlight: (input: UpdateHighlightInput) => Promise<Highlight | null>;
  deleteHighlight: (id: string) => Promise<void>;
  updateColorLabel: (color: string, label: string, hex?: string) => Promise<void>;
  clearError: () => void;
}

function applyThemeClass(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function parseReaderSettings(raw: string | undefined): ReaderSettings {
  if (!raw) return DEFAULT_READER_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    return { ...DEFAULT_READER_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  activeSection: "library",
  activeBookId: null,
  pendingJumpCfi: null,
  theme: "light",
  readerSettings: DEFAULT_READER_SETTINGS,
  appInfo: null,
  books: [],
  colorLabels: [],
  highlights: [],
  loading: false,
  importing: false,
  error: null,

  setActiveSection: (activeSection) => set({ activeSection }),
  clearError: () => set({ error: null }),

  setTheme: async (theme) => {
    applyThemeClass(theme);
    set({ theme });
    if (isTauriRuntime()) {
      try {
        await api.setSetting("theme", theme);
      } catch (err) {
        set({ error: String(err) });
      }
    }
  },

  updateReaderSettings: async (patch) => {
    const next = { ...get().readerSettings, ...patch };
    set({ readerSettings: next });
    if (isTauriRuntime()) {
      try {
        await api.setSetting("reader_settings", JSON.stringify(next));
      } catch (err) {
        set({ error: String(err) });
      }
    }
  },

  bootstrap: async () => {
    if (!isTauriRuntime()) {
      set({
        loading: false,
        error: null,
        colorLabels: [
          { color: "yellow", label: "Quan trọng", hex: "#FDE047", sort: 1 },
          { color: "green", label: "Ví dụ", hex: "#86EFAC", sort: 2 },
          { color: "blue", label: "Tham khảo", hex: "#93C5FD", sort: 3 },
          { color: "pink", label: "Chưa hiểu", hex: "#F9A8D4", sort: 4 },
          { color: "orange", label: "Cần xem lại", hex: "#FDBA74", sort: 5 },
          { color: "purple", label: "Ý tưởng", hex: "#D8B4FE", sort: 6 },
        ],
      });
      return;
    }

    set({ loading: true, error: null });
    try {
      const [appInfo, settings, colorLabels, books, highlights] = await Promise.all([
        api.getAppInfo(),
        api.getSettings(),
        api.getColorLabels(),
        api.listBooks(),
        api.listHighlights(),
      ]);

      const savedTheme = settings.find((s) => s.key === "theme")?.value;
      const theme: ThemeMode = savedTheme === "dark" ? "dark" : "light";
      applyThemeClass(theme);

      const readerSettings = parseReaderSettings(
        settings.find((s) => s.key === "reader_settings")?.value,
      );

      set({
        appInfo,
        colorLabels,
        books,
        highlights,
        theme,
        readerSettings,
        loading: false,
      });
    } catch (err) {
      set({ loading: false, error: String(err) });
    }
  },

  refreshBooks: async () => {
    if (!isTauriRuntime()) return;
    try {
      const books = await api.listBooks();
      set({ books });
    } catch (err) {
      set({ error: String(err) });
    }
  },

  importPaths: async (paths) => {
    if (!isTauriRuntime() || paths.length === 0) return null;
    set({ importing: true, error: null });
    try {
      const result = await api.importBooks(paths);
      const books = await api.listBooks();
      set({ books, importing: false });
      return result;
    } catch (err) {
      set({ importing: false, error: String(err) });
      return null;
    }
  },

  deleteBook: async (bookId) => {
    if (!isTauriRuntime()) return;
    try {
      await api.deleteBook(bookId);
      set((state) => ({
        books: state.books.filter((b) => b.id !== bookId),
        activeBookId: state.activeBookId === bookId ? null : state.activeBookId,
      }));
    } catch (err) {
      set({ error: String(err) });
    }
  },

  updateBookStatus: async (bookId, status) => {
    if (!isTauriRuntime()) return;
    try {
      await api.updateBookStatus(bookId, status);
      set((state) => ({
        books: state.books.map((b) => (b.id === bookId ? { ...b, status } : b)),
      }));
    } catch (err) {
      set({ error: String(err) });
    }
  },

  openBook: async (bookId, jumpCfi = null) => {
    set({ activeBookId: bookId, pendingJumpCfi: jumpCfi });
    if (isTauriRuntime()) {
      try {
        await api.markBookOpened(bookId);
      } catch (err) {
        set({ error: String(err) });
      }
    }
  },

  consumePendingJumpCfi: () => {
    const cfi = get().pendingJumpCfi;
    if (cfi !== null) set({ pendingJumpCfi: null });
    return cfi;
  },

  closeBook: async () => {
    set({ activeBookId: null, pendingJumpCfi: null });
    await get().refreshBooks();
  },

  updateBookProgressLocal: (bookId, cfi, percent) => {
    set((state) => ({
      books: state.books.map((b) =>
        b.id === bookId
          ? {
              ...b,
              lastCfi: cfi,
              progressPercent: percent,
              status: percent >= 0.99 ? "finished" : b.status === "unread" ? "reading" : b.status,
            }
          : b,
      ),
    }));
  },

  refreshHighlights: async () => {
    if (!isTauriRuntime()) return;
    try {
      const highlights = await api.listHighlights();
      set({ highlights });
    } catch (err) {
      set({ error: String(err) });
    }
  },

  createHighlight: async (input) => {
    if (!isTauriRuntime()) return null;
    try {
      const created = await api.createHighlight(input);
      set((state) => ({ highlights: [created, ...state.highlights] }));
      return created;
    } catch (err) {
      set({ error: String(err) });
      return null;
    }
  },

  updateHighlight: async (input) => {
    if (!isTauriRuntime()) return null;
    try {
      const updated = await api.updateHighlight(input);
      set((state) => ({
        highlights: state.highlights.map((h) => (h.id === updated.id ? updated : h)),
      }));
      return updated;
    } catch (err) {
      set({ error: String(err) });
      return null;
    }
  },

  deleteHighlight: async (id) => {
    if (!isTauriRuntime()) return;
    try {
      await api.deleteHighlight(id);
      set((state) => ({
        highlights: state.highlights.filter((h) => h.id !== id),
      }));
    } catch (err) {
      set({ error: String(err) });
    }
  },

  updateColorLabel: async (color, label, hex) => {
    if (!isTauriRuntime()) {
      set((state) => ({
        colorLabels: state.colorLabels.map((c) =>
          c.color === color ? { ...c, label, hex: hex ?? c.hex } : c,
        ),
      }));
      return;
    }
    try {
      const updated = await api.updateColorLabel(color, label, hex);
      set((state) => ({
        colorLabels: state.colorLabels.map((c) => (c.color === color ? updated : c)),
      }));
    } catch (err) {
      set({ error: String(err) });
    }
  },
}));

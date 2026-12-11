import { useCallback, useEffect, useRef, useState } from "react";
import "foliate-js/view.js";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  List,
  Maximize2,
  Minimize2,
  Type,
} from "lucide-react";
import { AppearancePanel } from "@/features/reader/AppearancePanel";
import type {
  FoliateRelocateDetail,
  FoliateTocItem,
  FoliateViewElement,
} from "@/features/reader/foliate";
import { buildReaderCss, READER_THEMES } from "@/features/reader/readerStyles";
import { TocSidebar } from "@/features/reader/TocSidebar";
import { api, isTauriRuntime } from "@/lib/api";
import { useAppStore, type ReaderSettings } from "@/store/useAppStore";

interface ReaderViewProps {
  bookId: string;
}

function applyRendererSettings(view: FoliateViewElement, settings: ReaderSettings) {
  const renderer = view.renderer;
  if (!renderer) return;
  renderer.setAttribute("flow", settings.flow);
  renderer.setAttribute("max-column-count", String(settings.columns));
  renderer.setAttribute("max-inline-size", `${settings.maxWidth}px`);
  renderer.setAttribute("margin", `${settings.margin}px`);
  renderer.setAttribute("gap", "5%");
  renderer.setStyles?.(buildReaderCss(settings));
}

export function ReaderView({ bookId }: ReaderViewProps) {
  const book = useAppStore((s) => s.books.find((b) => b.id === bookId) ?? null);
  const readerSettings = useAppStore((s) => s.readerSettings);
  const updateReaderSettings = useAppStore((s) => s.updateReaderSettings);
  const closeBook = useAppStore((s) => s.closeBook);
  const updateBookProgressLocal = useAppStore((s) => s.updateBookProgressLocal);

  const viewRef = useRef<FoliateViewElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestLocationRef = useRef<{ cfi: string | null; fraction: number } | null>(null);
  const settingsRef = useRef(readerSettings);
  settingsRef.current = readerSettings;

  const [toc, setToc] = useState<FoliateTocItem[]>([]);
  const [activeHref, setActiveHref] = useState<string | null>(null);
  const [chapterTitle, setChapterTitle] = useState<string>("");
  const [fraction, setFraction] = useState<number>(book?.progressPercent ?? 0);
  const [showToc, setShowToc] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const palette = READER_THEMES[readerSettings.theme];

  const flushProgress = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const latest = latestLocationRef.current;
    if (!latest || !isTauriRuntime()) return;
    try {
      await api.saveProgress(bookId, latest.cfi, latest.fraction);
    } catch {
      // ignore transient save error on teardown
    }
  }, [bookId]);

  const scheduleProgressSave = useCallback(
    (cfi: string | null, pct: number) => {
      latestLocationRef.current = { cfi, fraction: pct };
      updateBookProgressLocal(bookId, cfi, pct);

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        if (isTauriRuntime()) {
          void api.saveProgress(bookId, cfi, pct);
        }
      }, 600);
    },
    [bookId, updateBookProgressLocal],
  );

  // Open book inside <foliate-view>
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    let cancelled = false;

    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        void view.next();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        void view.prev();
      } else if (e.key === "Escape") {
        setFocusMode(false);
        setShowAppearance(false);
      }
    };

    const handleRelocate = (e: Event) => {
      const detail = (e as CustomEvent<FoliateRelocateDetail>).detail;
      if (!detail) return;
      const nextFraction = typeof detail.fraction === "number" ? detail.fraction : 0;
      const nextCfi = detail.cfi ?? null;
      setFraction(nextFraction);
      setActiveHref(detail.tocItem?.href ?? null);
      setChapterTitle(detail.tocItem?.label?.trim() ?? "");
      scheduleProgressSave(nextCfi, nextFraction);
    };

    const handleLoad = (e: Event) => {
      const detail = (e as CustomEvent<{ doc?: Document }>).detail;
      if (detail?.doc) {
        detail.doc.addEventListener("keydown", handleKey);
      }
    };

    view.addEventListener("relocate", handleRelocate);
    view.addEventListener("load", handleLoad);
    window.addEventListener("keydown", handleKey);

    async function loadBook() {
      setLoading(true);
      setLoadError(null);
      try {
        if (!isTauriRuntime()) {
          throw new Error("Cần chạy trong ứng dụng Tauri desktop để đọc file EPUB cục bộ.");
        }
        const [bytes, savedProgress] = await Promise.all([
          api.readBookFile(bookId),
          api.getProgress(bookId),
        ]);
        if (cancelled) return;

        const blobPart = bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ) as ArrayBuffer;
        const file = new File([blobPart], `${bookId}.epub`, {
          type: "application/epub+zip",
        });

        await view!.open(file);
        if (cancelled) {
          view!.close();
          return;
        }

        applyRendererSettings(view!, settingsRef.current);
        setToc(view!.book?.toc ?? []);

        await view!.init({
          lastLocation: savedProgress?.cfi ?? undefined,
          showTextStart: !savedProgress?.cfi,
        });

        if (!cancelled) {
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      }
    }

    void loadBook();

    return () => {
      cancelled = true;
      view.removeEventListener("relocate", handleRelocate);
      view.removeEventListener("load", handleLoad);
      window.removeEventListener("keydown", handleKey);
      void flushProgress();
      try {
        view.close();
      } catch {
        // ignore close errors
      }
    };
  }, [bookId, flushProgress, scheduleProgressSave]);

  // Apply live theme/font/layout changes without reloading the book
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !view.renderer) return;
    applyRendererSettings(view, readerSettings);
  }, [readerSettings]);

  const handleBack = async () => {
    await flushProgress();
    await closeBook();
  };

  const handleSelectToc = (href: string) => {
    void viewRef.current?.goTo(href);
  };

  const handleSliderChange = (value: number) => {
    setFraction(value);
    void viewRef.current?.goToFraction(value);
  };

  const pctDisplay = Math.round(fraction * 100);

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      className="relative flex h-screen w-screen flex-col overflow-hidden select-none"
    >
      {/* Top Toolbar */}
      {!focusMode && (
        <header
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
          }}
          className="z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => void handleBack()}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Thư viện</span>
            </button>

            <button
              type="button"
              aria-label="Mục lục"
              onClick={() => setShowToc((v) => !v)}
              className={`rounded-md p-2 hover:bg-black/5 dark:hover:bg-white/10 ${
                showToc ? "bg-black/10 dark:bg-white/15" : ""
              }`}
            >
              <List className="h-4 w-4" />
            </button>

            <div className="ml-1 min-w-0">
              <p className="truncate text-sm font-medium">
                {book?.title ?? "Đang đọc sách"}
              </p>
              {chapterTitle && (
                <p
                  style={{ color: palette.muted }}
                  className="truncate text-[11px]"
                >
                  {chapterTitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Tuỳ chỉnh giao diện đọc"
              onClick={() => setShowAppearance((v) => !v)}
              className={`rounded-md p-2 hover:bg-black/5 dark:hover:bg-white/10 ${
                showAppearance ? "bg-black/10 dark:bg-white/15" : ""
              }`}
            >
              <Type className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Chế độ tập trung"
              onClick={() => {
                setShowAppearance(false);
                setShowToc(false);
                setFocusMode(true);
              }}
              className="rounded-md p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Restore button in focus mode */}
      {focusMode && (
        <button
          type="button"
          aria-label="Thoát chế độ tập trung"
          onClick={() => setFocusMode(false)}
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            color: palette.fg,
          }}
          className="fixed top-3 right-3 z-30 rounded-md border p-2 opacity-35 shadow transition-opacity hover:opacity-100"
        >
          <Minimize2 className="h-4 w-4" />
        </button>
      )}

      {/* Appearance Popover */}
      {showAppearance && !focusMode && (
        <AppearancePanel
          settings={readerSettings}
          onChange={(patch) => void updateReaderSettings(patch)}
          onClose={() => setShowAppearance(false)}
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            color: palette.fg,
          }}
        />
      )}

      {/* Main Content Area: Optional TOC Sidebar + Foliate View */}
      <div className="relative flex flex-1 overflow-hidden">
        {showToc && !focusMode && (
          <TocSidebar
            items={toc}
            activeHref={activeHref}
            onSelect={handleSelectToc}
            onClose={() => setShowToc(false)}
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.fg,
            }}
          />
        )}

        <div className="relative flex-1 overflow-hidden">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center text-sm opacity-70">
              Đang mở sách...
            </div>
          )}

          {loadError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm font-medium text-destructive">
                Không thể mở sách: {loadError}
              </p>
              <button
                type="button"
                onClick={() => void handleBack()}
                className="rounded-md border px-3 py-1.5 text-sm"
              >
                Quay lại thư viện
              </button>
            </div>
          )}

          <foliate-view
            ref={viewRef}
            className="block h-full w-full"
          />
        </div>
      </div>

      {/* Bottom Progress / Navigation Bar */}
      {!focusMode && (
        <footer
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
          }}
          className="z-20 flex h-11 shrink-0 items-center gap-3 border-t px-4"
        >
          <button
            type="button"
            aria-label="Trang trước"
            onClick={() => void viewRef.current?.prev()}
            className="rounded p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={fraction}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            aria-label="Tiến độ đọc"
            className="h-1.5 flex-1 cursor-pointer accent-current"
          />

          <span
            style={{ color: palette.muted }}
            className="w-11 text-right text-xs tabular-nums"
          >
            {pctDisplay}%
          </span>

          <button
            type="button"
            aria-label="Trang sau"
            onClick={() => void viewRef.current?.next()}
            className="rounded p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </footer>
      )}
    </div>
  );
}

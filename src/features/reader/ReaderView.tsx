import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "foliate-js/view.js";
import { Overlayer } from "foliate-js/overlayer.js";
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  List,
  Maximize2,
  Minimize2,
  Type,
} from "lucide-react";
import { AppearancePanel } from "@/features/reader/AppearancePanel";
import type {
  FoliateDrawAnnotationDetail,
  FoliateRelocateDetail,
  FoliateShowAnnotationDetail,
  FoliateTocItem,
  FoliateViewElement,
} from "@/features/reader/foliate";
import { HighlightsPanel, type ReaderPanelTab } from "@/features/reader/HighlightsPanel";
import { HighlightToolbar } from "@/features/reader/HighlightToolbar";
import { buildReaderCss, READER_THEMES } from "@/features/reader/readerStyles";
import { TocSidebar } from "@/features/reader/TocSidebar";
import { api, isTauriRuntime, type Highlight, type HighlightStyle, type Note } from "@/lib/api";
import { useAppStore, type ReaderSettings } from "@/store/useAppStore";

interface ReaderViewProps {
  bookId: string;
}

interface ActiveSelectionPopover {
  x: number;
  y: number;
  cfiRange: string;
  quote: string;
  existingHighlight: Highlight | null;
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

function getScreenCoordsForRange(range: Range): { x: number; y: number } {
  const rect = range.getBoundingClientRect();
  const doc = range.startContainer.ownerDocument;
  const frameEl = doc?.defaultView?.frameElement;
  const frameRect = frameEl?.getBoundingClientRect();
  return {
    x: (frameRect?.left ?? 0) + rect.left + rect.width / 2,
    y: (frameRect?.top ?? 0) + rect.top,
  };
}

export function ReaderView({ bookId }: ReaderViewProps) {
  const book = useAppStore((s) => s.books.find((b) => b.id === bookId) ?? null);
  const allHighlights = useAppStore((s) => s.highlights);
  const allNotes = useAppStore((s) => s.notes);
  const allTags = useAppStore((s) => s.tags);
  const colorLabels = useAppStore((s) => s.colorLabels);
  const readerSettings = useAppStore((s) => s.readerSettings);
  const updateReaderSettings = useAppStore((s) => s.updateReaderSettings);
  const closeBook = useAppStore((s) => s.closeBook);
  const consumePendingJumpCfi = useAppStore((s) => s.consumePendingJumpCfi);
  const updateBookProgressLocal = useAppStore((s) => s.updateBookProgressLocal);
  const createHighlight = useAppStore((s) => s.createHighlight);
  const updateHighlight = useAppStore((s) => s.updateHighlight);
  const deleteHighlight = useAppStore((s) => s.deleteHighlight);
  const createNote = useAppStore((s) => s.createNote);
  const updateNote = useAppStore((s) => s.updateNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const setItemTags = useAppStore((s) => s.setItemTags);
  const exportNotes = useAppStore((s) => s.exportNotes);

  const bookHighlights = useMemo(
    () => allHighlights.filter((h) => h.bookId === bookId),
    [allHighlights, bookId],
  );
  const bookNotes = useMemo(
    () => allNotes.filter((n) => n.bookId === bookId),
    [allNotes, bookId],
  );
  const allTagNames = useMemo(() => allTags.map((t) => t.name), [allTags]);

  const viewRef = useRef<FoliateViewElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestLocationRef = useRef<{ cfi: string | null; fraction: number } | null>(null);
  const settingsRef = useRef(readerSettings);
  settingsRef.current = readerSettings;
  const bookHighlightsRef = useRef(bookHighlights);
  bookHighlightsRef.current = bookHighlights;
  const colorLabelsRef = useRef(colorLabels);
  colorLabelsRef.current = colorLabels;
  const chapterTitleRef = useRef("");

  const [toc, setToc] = useState<FoliateTocItem[]>([]);
  const [activeHref, setActiveHref] = useState<string | null>(null);
  const [chapterTitle, setChapterTitle] = useState<string>("");
  const [currentCfi, setCurrentCfi] = useState<string | null>(book?.lastCfi ?? null);
  const [fraction, setFraction] = useState<number>(book?.progressPercent ?? 0);
  const [showToc, setShowToc] = useState(false);
  const [showHighlights, setShowHighlights] = useState(false);
  const [panelTab, setPanelTab] = useState<ReaderPanelTab>("highlights");
  const [editingHlNoteId, setEditingHlNoteId] = useState<string | null>(null);
  const [showAppearance, setShowAppearance] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<HighlightStyle>("highlight");
  const [popover, setPopover] = useState<ActiveSelectionPopover | null>(null);

  chapterTitleRef.current = chapterTitle;
  const palette = READER_THEMES[readerSettings.theme];

  const syncAllAnnotations = useCallback((view: FoliateViewElement) => {
    for (const h of bookHighlightsRef.current) {
      void view.addAnnotation({
        value: h.cfiRange,
        color: h.color,
        style: h.style,
        id: h.id,
      });
    }
  }, []);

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
        setPopover(null);
        void view.next();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setPopover(null);
        void view.prev();
      } else if (e.key === "Escape") {
        setFocusMode(false);
        setShowAppearance(false);
        setPopover(null);
      }
    };

    const handleRelocate = (e: Event) => {
      const detail = (e as CustomEvent<FoliateRelocateDetail>).detail;
      if (!detail) return;
      const nextFraction = typeof detail.fraction === "number" ? detail.fraction : 0;
      const nextCfi = detail.cfi ?? null;
      setFraction(nextFraction);
      setCurrentCfi(nextCfi);
      setActiveHref(detail.tocItem?.href ?? null);
      setChapterTitle(detail.tocItem?.label?.trim() ?? "");
      setPopover(null);
      scheduleProgressSave(nextCfi, nextFraction);
    };

    const handleDrawAnnotation = (e: Event) => {
      const detail = (e as CustomEvent<FoliateDrawAnnotationDetail>).detail;
      if (!detail) return;
      const { draw, annotation } = detail;
      const colorInfo = colorLabelsRef.current.find((c) => c.color === annotation.color);
      const hex = colorInfo?.hex ?? "#FDE047";
      const drawFn =
        annotation.style === "underline"
          ? Overlayer.underline
          : annotation.style === "squiggly"
            ? Overlayer.squiggly
            : Overlayer.highlight;
      draw(drawFn, { color: hex, width: 2 });
    };

    const handleCreateOverlay = () => {
      syncAllAnnotations(view);
    };

    const handleShowAnnotation = (e: Event) => {
      const detail = (e as CustomEvent<FoliateShowAnnotationDetail>).detail;
      if (!detail) return;
      const existing = bookHighlightsRef.current.find((h) => h.cfiRange === detail.value);
      if (!existing) return;
      const { x, y } = getScreenCoordsForRange(detail.range);
      setPopover({
        x,
        y,
        cfiRange: existing.cfiRange,
        quote: existing.quote ?? "",
        existingHighlight: existing,
      });
    };

    const handleLoad = (e: Event) => {
      const detail = (e as CustomEvent<{ doc?: Document; index?: number }>).detail;
      const doc = detail?.doc;
      const index = detail?.index;
      if (!doc || typeof index !== "number") return;

      doc.addEventListener("keydown", handleKey);

      const handleSelection = () => {
        const sel = doc.getSelection();
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
          return;
        }
        const quote = sel.toString().trim();
        if (!quote) return;
        const range = sel.getRangeAt(0).cloneRange();
        try {
          const cfiRange = view.getCFI(index, range);
          if (!cfiRange) return;
          const { x, y } = getScreenCoordsForRange(range);
          setPopover({
            x,
            y,
            cfiRange,
            quote,
            existingHighlight: null,
          });
        } catch {
          // ignore invalid CFI selection ranges
        }
      };

      doc.addEventListener("mouseup", () => {
        window.setTimeout(handleSelection, 10);
      });
      doc.addEventListener("mousedown", () => {
        setPopover(null);
      });
    };

    view.addEventListener("relocate", handleRelocate);
    view.addEventListener("load", handleLoad);
    view.addEventListener("draw-annotation", handleDrawAnnotation);
    view.addEventListener("create-overlay", handleCreateOverlay);
    view.addEventListener("show-annotation", handleShowAnnotation);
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

        const jumpCfi = consumePendingJumpCfi();
        const initialLocation = jumpCfi ?? savedProgress?.cfi ?? undefined;

        await view!.init({
          lastLocation: initialLocation,
          showTextStart: !initialLocation,
        });

        if (!cancelled) {
          syncAllAnnotations(view!);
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
      view.removeEventListener("draw-annotation", handleDrawAnnotation);
      view.removeEventListener("create-overlay", handleCreateOverlay);
      view.removeEventListener("show-annotation", handleShowAnnotation);
      window.removeEventListener("keydown", handleKey);
      void flushProgress();
      try {
        view.close();
      } catch {
        // ignore close errors
      }
    };
  }, [bookId, consumePendingJumpCfi, flushProgress, scheduleProgressSave, syncAllAnnotations]);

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
    setPopover(null);
    void viewRef.current?.goTo(href);
  };

  const handleSliderChange = (value: number) => {
    setFraction(value);
    void viewRef.current?.goToFraction(value);
  };

  const handlePickColor = async (color: string) => {
    const view = viewRef.current;
    if (!popover || !view) return;

    if (popover.existingHighlight) {
      const updated = await updateHighlight({
        id: popover.existingHighlight.id,
        color,
      });
      if (updated) {
        void view.addAnnotation({
          value: updated.cfiRange,
          color: updated.color,
          style: updated.style,
          id: updated.id,
        });
        setPopover({ ...popover, existingHighlight: updated });
      }
    } else {
      const created = await createHighlight({
        bookId,
        cfiRange: popover.cfiRange,
        quote: popover.quote,
        chapter: chapterTitleRef.current || null,
        color,
        style: selectedStyle,
      });
      if (created) {
        void view.addAnnotation({
          value: created.cfiRange,
          color: created.color,
          style: created.style,
          id: created.id,
        });
      }
      setPopover(null);
    }
  };

  const handleSelectStyle = async (style: HighlightStyle) => {
    setSelectedStyle(style);
    const view = viewRef.current;
    if (!popover?.existingHighlight || !view) return;
    const updated = await updateHighlight({
      id: popover.existingHighlight.id,
      style,
    });
    if (updated) {
      void view.addAnnotation({
        value: updated.cfiRange,
        color: updated.color,
        style: updated.style,
        id: updated.id,
      });
      setPopover({ ...popover, existingHighlight: updated });
    }
  };

  const handleDeleteHighlightById = async (id: string) => {
    const target = bookHighlights.find((h) => h.id === id);
    await deleteHighlight(id);
    if (target && viewRef.current) {
      void viewRef.current.deleteAnnotation({ value: target.cfiRange });
    }
    if (popover?.existingHighlight?.id === id) {
      setPopover(null);
    }
  };

  const handleChangeHighlightColorFromPanel = async (id: string, color: string) => {
    const updated = await updateHighlight({ id, color });
    if (updated && viewRef.current) {
      void viewRef.current.addAnnotation({
        value: updated.cfiRange,
        color: updated.color,
        style: updated.style,
        id: updated.id,
      });
    }
  };

  const handleOpenNoteFromToolbar = async () => {
    if (!popover || !viewRef.current) return;
    let target = popover.existingHighlight;
    if (!target) {
      const defaultColor = colorLabels[0]?.color ?? "yellow";
      const created = await createHighlight({
        bookId,
        cfiRange: popover.cfiRange,
        quote: popover.quote,
        chapter: chapterTitleRef.current || null,
        color: defaultColor,
        style: selectedStyle,
      });
      if (!created) return;
      void viewRef.current.addAnnotation({
        value: created.cfiRange,
        color: created.color,
        style: created.style,
        id: created.id,
      });
      target = created;
    }
    setPopover(null);
    setPanelTab("highlights");
    setEditingHlNoteId(target.id);
    setShowHighlights(true);
  };

  const handleQuickBookmark = async () => {
    if (!currentCfi) return;
    const existing = bookNotes.find((n) => n.type === "bookmark" && n.cfi === currentCfi);
    if (existing) {
      await deleteNote(existing.id);
      return;
    }
    await createNote({
      bookId,
      type: "bookmark",
      cfi: currentCfi,
      chapter: chapterTitle || null,
      title: chapterTitle || `Vị trí ${Math.round(fraction * 100)}%`,
      bodyMd: "",
    });
  };

  const handleSaveHighlightNote = async (
    highlight: Highlight,
    existingNote: Note | null,
    bodyMd: string,
  ) => {
    if (existingNote) {
      if (!bodyMd.trim()) {
        await deleteNote(existingNote.id);
      } else {
        await updateNote({ id: existingNote.id, bodyMd });
      }
    } else if (bodyMd.trim()) {
      await createNote({
        bookId,
        type: "highlight_note",
        highlightId: highlight.id,
        cfi: highlight.cfiRange,
        chapter: highlight.chapter,
        title: null,
        bodyMd,
      });
    }
  };

  const isCurrentBookmarked = Boolean(
    currentCfi && bookNotes.some((n) => n.type === "bookmark" && n.cfi === currentCfi),
  );

  const pctDisplay = Math.round(fraction * 100);

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      className="relative flex h-screen w-screen flex-col overflow-hidden select-none"
      onMouseDown={() => setPopover(null)}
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
              title={isCurrentBookmarked ? "Bỏ bookmark vị trí này" : "Đánh dấu vị trí này"}
              aria-label="Bookmark"
              onClick={() => void handleQuickBookmark()}
              className={`rounded-md p-2 hover:bg-black/5 dark:hover:bg-white/10 ${
                isCurrentBookmarked ? "text-amber-500" : ""
              }`}
            >
              <Bookmark className="h-4 w-4" fill={isCurrentBookmarked ? "currentColor" : "none"} />
            </button>

            <button
              type="button"
              aria-label="Danh sách highlight và ghi chú"
              onClick={() => setShowHighlights((v) => !v)}
              className={`flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 ${
                showHighlights ? "bg-black/10 dark:bg-white/15" : ""
              }`}
            >
              <Highlighter className="h-4 w-4" />
              {bookHighlights.length + bookNotes.length > 0 && (
                <span className="tabular-nums">{bookHighlights.length + bookNotes.length}</span>
              )}
            </button>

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
                setShowHighlights(false);
                setPopover(null);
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

      {/* Floating Highlight Toolbar */}
      {popover && (
        <HighlightToolbar
          x={popover.x}
          y={popover.y}
          colorLabels={colorLabels}
          selectedStyle={selectedStyle}
          existingHighlight={popover.existingHighlight}
          quote={popover.quote}
          onSelectStyle={(s) => void handleSelectStyle(s)}
          onPickColor={(c) => void handlePickColor(c)}
          onOpenNote={() => void handleOpenNoteFromToolbar()}
          onDelete={
            popover.existingHighlight
              ? () => void handleDeleteHighlightById(popover.existingHighlight!.id)
              : undefined
          }
          onClose={() => setPopover(null)}
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            color: palette.fg,
          }}
        />
      )}

      {/* Main Content Area: TOC Sidebar + Foliate View + Highlights Panel */}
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

        {showHighlights && !focusMode && (
          <HighlightsPanel
            bookId={bookId}
            bookTitle={book?.title ?? "esach"}
            currentCfi={currentCfi}
            currentChapter={chapterTitle}
            highlights={bookHighlights}
            notes={bookNotes}
            colorLabels={colorLabels}
            allTagNames={allTagNames}
            activeTab={panelTab}
            editingHighlightNoteForId={editingHlNoteId}
            onChangeTab={setPanelTab}
            onClearEditingHighlightNote={() => setEditingHlNoteId(null)}
            onJump={(cfi) => void viewRef.current?.goTo(cfi)}
            onChangeColor={(id, color) => void handleChangeHighlightColorFromPanel(id, color)}
            onDeleteHighlight={(id) => void handleDeleteHighlightById(id)}
            onSetHighlightTags={(id, tags) => void setItemTags(id, "highlight", tags)}
            onSaveHighlightNote={handleSaveHighlightNote}
            onCreateBookmark={async (title) => {
              if (!currentCfi) return;
              await createNote({
                bookId,
                type: "bookmark",
                cfi: currentCfi,
                chapter: chapterTitle || null,
                title,
                bodyMd: "",
              });
            }}
            onCreateFreeNote={async (type, title, bodyMd, tags) => {
              await createNote({
                bookId,
                type,
                chapter: type === "chapter" ? chapterTitle || null : null,
                title,
                bodyMd,
                tags,
              });
            }}
            onUpdateNote={async (id, title, bodyMd, tags) => {
              await updateNote({ id, title, bodyMd, tags });
            }}
            onDeleteNote={deleteNote}
            onExportMarkdown={async () => {
              await exportNotes(bookId, "markdown", book?.title ?? "esach-notes");
            }}
            onClose={() => setShowHighlights(false)}
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.fg,
            }}
          />
        )}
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

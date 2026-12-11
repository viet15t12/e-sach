import { useMemo, useState } from "react";
import {
  Bookmark,
  BookOpen,
  Check,
  Download,
  FileText,
  Highlighter,
  Pencil,
  Search,
  StickyNote,
  Tag as TagIcon,
  Trash2,
  X,
} from "lucide-react";
import { MarkdownPreview } from "@/components/MarkdownEditor";
import { TagInput } from "@/components/TagInput";
import { Button } from "@/components/ui/button";
import type { ExportFormat, Highlight, Note } from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";

type ItemFilter = "all" | "highlight" | "highlight_note" | "bookmark" | "book" | "chapter";

type UnifiedItem =
  | { kind: "highlight"; id: string; bookId: string; updatedAt: number; data: Highlight }
  | { kind: "note"; id: string; bookId: string; updatedAt: number; data: Note };

const FILTER_LABELS: { id: ItemFilter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "highlight", label: "Highlight" },
  { id: "highlight_note", label: "Ghi chú highlight" },
  { id: "bookmark", label: "Bookmark" },
  { id: "book", label: "Ghi chú sách" },
  { id: "chapter", label: "Ghi chú chương" },
];

export function NotesView() {
  const books = useAppStore((s) => s.books);
  const highlights = useAppStore((s) => s.highlights);
  const notes = useAppStore((s) => s.notes);
  const tags = useAppStore((s) => s.tags);
  const colorLabels = useAppStore((s) => s.colorLabels);
  const updateColorLabel = useAppStore((s) => s.updateColorLabel);
  const deleteHighlight = useAppStore((s) => s.deleteHighlight);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const setItemTags = useAppStore((s) => s.setItemTags);
  const exportNotes = useAppStore((s) => s.exportNotes);
  const openBook = useAppStore((s) => s.openBook);

  const [query, setQuery] = useState("");
  const [itemFilter, setItemFilter] = useState<ItemFilter>("all");
  const [bookFilter, setBookFilter] = useState<string>("all");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [editingColor, setEditingColor] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState("");
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const colorMap = useMemo(
    () => new Map(colorLabels.map((c) => [c.color, c])),
    [colorLabels],
  );
  const allTagNames = useMemo(() => tags.map((t) => t.name), [tags]);

  const highlightNoteMap = useMemo(() => {
    const map = new Map<string, Note>();
    for (const n of notes) {
      if (n.type === "highlight_note" && n.highlightId) {
        map.set(n.highlightId, n);
      }
    }
    return map;
  }, [notes]);

  const unifiedItems = useMemo<UnifiedItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: UnifiedItem[] = [];

    for (const h of highlights) {
      if (itemFilter !== "all" && itemFilter !== "highlight") continue;
      if (bookFilter !== "all" && h.bookId !== bookFilter) continue;
      if (colorFilter !== "all" && h.color !== colorFilter) continue;
      if (tagFilter !== "all" && !h.tags.includes(tagFilter)) continue;
      if (q) {
        const bookTitle = bookMap.get(h.bookId)?.title ?? "";
        const attached = highlightNoteMap.get(h.id)?.bodyMd ?? "";
        const hit =
          (h.quote ?? "").toLowerCase().includes(q) ||
          (h.chapter ?? "").toLowerCase().includes(q) ||
          bookTitle.toLowerCase().includes(q) ||
          attached.toLowerCase().includes(q) ||
          h.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) continue;
      }
      list.push({ kind: "highlight", id: h.id, bookId: h.bookId, updatedAt: h.updatedAt, data: h });
    }

    for (const n of notes) {
      if (itemFilter === "highlight") continue;
      if (itemFilter !== "all" && n.type !== itemFilter) continue;
      if (colorFilter !== "all") continue; // color filter applies to highlights
      if (bookFilter !== "all" && n.bookId !== bookFilter) continue;
      if (tagFilter !== "all" && !n.tags.includes(tagFilter)) continue;
      if (q) {
        const bookTitle = bookMap.get(n.bookId)?.title ?? "";
        const hit =
          (n.title ?? "").toLowerCase().includes(q) ||
          n.bodyMd.toLowerCase().includes(q) ||
          (n.chapter ?? "").toLowerCase().includes(q) ||
          bookTitle.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) continue;
      }
      list.push({ kind: "note", id: n.id, bookId: n.bookId, updatedAt: n.updatedAt, data: n });
    }

    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [
    highlights,
    notes,
    itemFilter,
    bookFilter,
    colorFilter,
    tagFilter,
    query,
    bookMap,
    highlightNoteMap,
  ]);

  const handleExport = async (format: ExportFormat) => {
    const targetBookId = bookFilter === "all" ? null : bookFilter;
    const defaultName = targetBookId
      ? bookMap.get(targetBookId)?.title ?? "esach-notes"
      : "esach-all-notes";
    const savedPath = await exportNotes(targetBookId, format, defaultName);
    if (savedPath) {
      setExportNotice(`Đã xuất ${format.toUpperCase()} tới: ${savedPath}`);
    }
  };

  const startEditLabel = (color: string, currentLabel: string) => {
    setEditingColor(color);
    setDraftLabel(currentLabel);
  };

  const commitEditLabel = async (color: string) => {
    const trimmed = draftLabel.trim();
    if (trimmed) {
      await updateColorLabel(color, trimmed);
    }
    setEditingColor(null);
  };

  return (
    <section className="space-y-6">
      {/* Header + Export buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Highlight &amp; Ghi chú</h1>
          <p className="text-sm text-muted-foreground">
            {highlights.length} highlight · {notes.length} ghi chú &amp; bookmark · {tags.length} tag
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleExport("markdown")}>
            <Download className="h-4 w-4" />
            <span>Xuất Markdown</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleExport("html")}>
            <span>HTML</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleExport("json")}>
            <span>JSON</span>
          </Button>
        </div>
      </div>

      {exportNotice && (
        <div className="flex items-center justify-between rounded-md border bg-card px-4 py-2 text-sm">
          <span className="truncate">{exportNotice}</span>
          <button
            type="button"
            className="ml-3 shrink-0 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setExportNotice(null)}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Editable Color Labels */}
      <div className="rounded-lg border bg-card p-4">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Highlighter className="h-3.5 w-3.5" />
          <span>Ý nghĩa các màu highlight (bấm biểu tượng bút để đổi tên)</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {colorLabels.map((item) => {
            const isEditing = editingColor === item.color;
            return (
              <div
                key={item.color}
                className="flex items-center gap-2.5 rounded-md border px-3 py-1.5 text-sm"
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: item.hex }}
                />

                {isEditing ? (
                  <form
                    className="flex flex-1 items-center gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void commitEditLabel(item.color);
                    }}
                  >
                    <input
                      type="text"
                      value={draftLabel}
                      onChange={(e) => setDraftLabel(e.target.value)}
                      autoFocus
                      className="h-7 min-w-0 flex-1 rounded border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-ring"
                    />
                    <button
                      type="submit"
                      aria-label="Lưu nhãn"
                      className="rounded p-1 text-emerald-600 hover:bg-accent"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Huỷ"
                      onClick={() => setEditingColor(null)}
                      className="rounded p-1 text-muted-foreground hover:bg-accent"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 truncate text-xs font-medium">{item.label}</span>
                    <button
                      type="button"
                      aria-label={`Đổi nhãn màu ${item.label}`}
                      onClick={() => startEditLabel(item.color, item.label)}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm trong trích dẫn, ghi chú, tag hoặc tên sách..."
              className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-9 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <select
            value={bookFilter}
            onChange={(e) => setBookFilter(e.target.value)}
            aria-label="Lọc theo sách"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">Tất cả sách</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title ?? "Không có tiêu đề"}
              </option>
            ))}
          </select>
        </div>

        {/* Kind Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_LABELS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setItemFilter(f.id);
                if (f.id !== "all" && f.id !== "highlight") {
                  setColorFilter("all");
                }
              }}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                itemFilter === f.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Color & Tag Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {colorLabels.map((c) => (
              <button
                key={c.color}
                type="button"
                onClick={() => setColorFilter(colorFilter === c.color ? "all" : c.color)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${
                  colorFilter === c.color
                    ? "border-primary bg-secondary font-medium text-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: c.hex }}
                />
                <span>{c.label}</span>
              </button>
            ))}
          </div>

          {tags.length > 0 && (
            <>
              <div className="h-4 w-px bg-border" />
              <div className="flex flex-wrap items-center gap-1.5">
                <TagIcon className="h-3.5 w-3.5 text-muted-foreground" />
                {tags.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTagFilter(tagFilter === t.name ? "all" : t.name)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs ${
                      tagFilter === t.name
                        ? "border-primary bg-secondary font-medium text-foreground"
                        : "bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    #{t.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Unified Results */}
      {unifiedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-card p-10 text-center">
          <StickyNote className="mb-2 h-8 w-8 text-muted-foreground" />
          <p className="font-medium">Không có mục nào phù hợp</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Mở sách để tạo highlight, ghi chú Markdown hoặc bookmark, rồi xem tổng hợp và xuất tại đây.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {unifiedItems.map((item) => {
            const book = bookMap.get(item.bookId);

            if (item.kind === "highlight") {
              const h = item.data;
              const colorInfo = colorMap.get(h.color);
              const attached = highlightNoteMap.get(h.id);
              return (
                <div
                  key={`hl-${h.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => void openBook(h.bookId, h.cfiRange)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void openBook(h.bookId, h.cfiRange);
                    }
                  }}
                  className="group flex cursor-pointer flex-col gap-2.5 rounded-lg border bg-card p-4 transition-shadow hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                        style={{ backgroundColor: colorInfo?.hex ?? "#FDE047" }}
                      />
                      <span className="text-xs font-medium">{colorInfo?.label ?? h.color}</span>
                    </div>

                    <button
                      type="button"
                      aria-label="Xoá highlight"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteHighlight(h.id);
                      }}
                      className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <blockquote
                    style={{ borderLeftColor: colorInfo?.hex ?? "#FDE047" }}
                    className="line-clamp-4 border-l-2 pl-3 text-sm leading-relaxed"
                  >
                    {h.quote || "(Đoạn đánh dấu)"}
                  </blockquote>

                  {attached && attached.bodyMd.trim() && (
                    <div className="rounded-md bg-muted/60 p-2.5">
                      <MarkdownPreview content={attached.bodyMd} />
                    </div>
                  )}

                  <TagInput
                    tags={h.tags}
                    suggestions={allTagNames}
                    onChange={(next) => void setItemTags(h.id, "highlight", next)}
                    compact
                  />

                  <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1 truncate">
                      <BookOpen className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{book?.title ?? "Không rõ sách"}</span>
                    </span>
                    {h.chapter && <span className="shrink-0 truncate max-w-[40%]">{h.chapter}</span>}
                  </div>
                </div>
              );
            }

            const n = item.data;
            const typeIcon =
              n.type === "bookmark" ? (
                <Bookmark className="h-3.5 w-3.5 text-amber-500" />
              ) : n.type === "highlight_note" ? (
                <StickyNote className="h-3.5 w-3.5 text-blue-500" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-emerald-600" />
              );
            const typeLabel =
              n.type === "bookmark"
                ? "Bookmark"
                : n.type === "highlight_note"
                  ? "Ghi chú highlight"
                  : n.type === "chapter"
                    ? "Ghi chú chương"
                    : "Ghi chú sách";

            return (
              <div
                key={`note-${n.id}`}
                role="button"
                tabIndex={0}
                onClick={() => void openBook(n.bookId, n.cfi)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void openBook(n.bookId, n.cfi);
                  }
                }}
                className="group flex cursor-pointer flex-col gap-2.5 rounded-lg border bg-card p-4 transition-shadow hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {typeIcon}
                    <span className="text-xs font-medium">{typeLabel}</span>
                  </div>

                  <button
                    type="button"
                    aria-label="Xoá ghi chú"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteNote(n.id);
                    }}
                    className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {n.title && <p className="text-sm font-semibold">{n.title}</p>}
                {n.bodyMd.trim() && <MarkdownPreview content={n.bodyMd} />}

                <TagInput
                  tags={n.tags}
                  suggestions={allTagNames}
                  onChange={(next) => void setItemTags(n.id, "note", next)}
                  compact
                />

                <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1 truncate">
                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{book?.title ?? "Không rõ sách"}</span>
                  </span>
                  {n.chapter && <span className="shrink-0 truncate max-w-[40%]">{n.chapter}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

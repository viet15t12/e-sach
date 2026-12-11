import { useMemo, useState } from "react";
import { BookOpen, Check, Highlighter, Pencil, Search, Trash2, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

export function NotesView() {
  const books = useAppStore((s) => s.books);
  const highlights = useAppStore((s) => s.highlights);
  const colorLabels = useAppStore((s) => s.colorLabels);
  const updateColorLabel = useAppStore((s) => s.updateColorLabel);
  const deleteHighlight = useAppStore((s) => s.deleteHighlight);
  const openBook = useAppStore((s) => s.openBook);

  const [query, setQuery] = useState("");
  const [bookFilter, setBookFilter] = useState<string>("all");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [editingColor, setEditingColor] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState("");

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const colorMap = useMemo(
    () => new Map(colorLabels.map((c) => [c.color, c])),
    [colorLabels],
  );

  const filteredHighlights = useMemo(() => {
    const q = query.trim().toLowerCase();
    return highlights.filter((h) => {
      if (bookFilter !== "all" && h.bookId !== bookFilter) return false;
      if (colorFilter !== "all" && h.color !== colorFilter) return false;
      if (!q) return true;
      const bookTitle = bookMap.get(h.bookId)?.title ?? "";
      return (
        (h.quote ?? "").toLowerCase().includes(q) ||
        (h.chapter ?? "").toLowerCase().includes(q) ||
        bookTitle.toLowerCase().includes(q)
      );
    });
  }, [highlights, bookFilter, colorFilter, query, bookMap]);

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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Highlight &amp; Ghi chú</h1>
        <p className="text-sm text-muted-foreground">
          {highlights.length} highlight trên toàn thư viện · Bấm vào nhãn màu để đổi ý nghĩa.
        </p>
      </div>

      {/* Editable Color Labels */}
      <div className="rounded-lg border bg-card p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium">
          <Highlighter className="h-4 w-4 text-muted-foreground" />
          <span>Ý nghĩa các màu highlight</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {colorLabels.map((item) => {
            const isEditing = editingColor === item.color;
            return (
              <div
                key={item.color}
                className="flex items-center gap-2.5 rounded-md border px-3 py-2 text-sm"
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-black/15"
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
                    <span className="flex-1 truncate font-medium">{item.label}</span>
                    <button
                      type="button"
                      aria-label={`Đổi nhãn màu ${item.label}`}
                      onClick={() => startEditLabel(item.color, item.label)}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong trích dẫn, chương hoặc tên sách..."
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

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setColorFilter("all")}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
              colorFilter === "all"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            Tất cả màu
          </button>
          {colorLabels.map((c) => (
            <button
              key={c.color}
              type="button"
              onClick={() => setColorFilter(colorFilter === c.color ? "all" : c.color)}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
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
      </div>

      {/* Highlights List */}
      {filteredHighlights.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-card p-10 text-center">
          <Highlighter className="mb-2 h-8 w-8 text-muted-foreground" />
          <p className="font-medium">
            {highlights.length === 0
              ? "Chưa có highlight nào"
              : "Không có highlight nào khớp bộ lọc"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Mở một cuốn sách và bôi đen văn bản để đánh dấu với nhiều màu sắc.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredHighlights.map((h) => {
            const book = bookMap.get(h.bookId);
            const colorInfo = colorMap.get(h.color);
            return (
              <div
                key={h.id}
                role="button"
                tabIndex={0}
                onClick={() => void openBook(h.bookId, h.cfiRange)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void openBook(h.bookId, h.cfiRange);
                  }
                }}
                className="group flex cursor-pointer flex-col gap-2 rounded-lg border bg-card p-4 transition-shadow hover:shadow-sm"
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

                <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1 truncate">
                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{book?.title ?? "Không rõ sách"}</span>
                  </span>
                  {h.chapter && <span className="shrink-0 truncate max-w-[40%]">{h.chapter}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

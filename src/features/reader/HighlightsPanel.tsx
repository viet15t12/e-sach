import { useMemo, useState } from "react";
import { Highlighter, Search, Trash2, X } from "lucide-react";
import type { ColorLabel, Highlight } from "@/lib/api";

interface HighlightsPanelProps {
  highlights: Highlight[];
  colorLabels: ColorLabel[];
  onJump: (cfiRange: string) => void;
  onChangeColor: (id: string, color: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  style?: React.CSSProperties;
}

const STYLE_LABELS: Record<string, string> = {
  highlight: "Nền tô",
  underline: "Gạch chân",
  squiggly: "Lượn sóng",
};

export function HighlightsPanel({
  highlights,
  colorLabels,
  onJump,
  onChangeColor,
  onDelete,
  onClose,
  style,
}: HighlightsPanelProps) {
  const [query, setQuery] = useState("");
  const [colorFilter, setColorFilter] = useState<string>("all");
  const [chapterFilter, setChapterFilter] = useState<string>("all");

  const colorMap = useMemo(
    () => new Map(colorLabels.map((c) => [c.color, c])),
    [colorLabels],
  );

  const chapters = useMemo(() => {
    const set = new Set<string>();
    for (const h of highlights) {
      if (h.chapter) set.add(h.chapter);
    }
    return Array.from(set);
  }, [highlights]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return highlights.filter((h) => {
      if (colorFilter !== "all" && h.color !== colorFilter) return false;
      if (chapterFilter !== "all" && (h.chapter ?? "") !== chapterFilter) return false;
      if (!q) return true;
      return (
        (h.quote ?? "").toLowerCase().includes(q) ||
        (h.chapter ?? "").toLowerCase().includes(q)
      );
    });
  }, [highlights, query, colorFilter, chapterFilter]);

  return (
    <aside
      style={style}
      className="flex h-full w-80 shrink-0 flex-col border-l"
    >
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Highlighter className="h-4 w-4 opacity-75" />
          <span className="text-sm font-semibold">
            Highlight ({highlights.length})
          </span>
        </div>
        <button
          type="button"
          aria-label="Đóng panel highlight"
          onClick={onClose}
          className="rounded p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-2.5 border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 opacity-55" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong highlight..."
            className="h-8 w-full rounded-md border border-current/15 bg-transparent pr-2.5 pl-8 text-xs outline-none focus:border-blue-500"
          />
        </div>

        {/* Color filter chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setColorFilter("all")}
            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
              colorFilter === "all"
                ? "border-blue-500 bg-blue-500/15"
                : "border-current/15 opacity-75 hover:opacity-100"
            }`}
          >
            Tất cả
          </button>
          {colorLabels.map((c) => (
            <button
              key={c.color}
              type="button"
              title={c.label}
              onClick={() => setColorFilter(colorFilter === c.color ? "all" : c.color)}
              className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
                colorFilter === c.color
                  ? "border-blue-500 bg-blue-500/15 font-medium"
                  : "border-current/15 opacity-80 hover:opacity-100"
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: c.hex }}
              />
              <span className="max-w-[72px] truncate">{c.label}</span>
            </button>
          ))}
        </div>

        {/* Chapter filter */}
        {chapters.length > 0 && (
          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            aria-label="Lọc theo chương"
            className="h-8 w-full rounded-md border border-current/15 bg-transparent px-2 text-xs outline-none"
          >
            <option value="all">Tất cả các chương</option>
            {chapters.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Highlight List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs opacity-65">
            {highlights.length === 0
              ? "Bôi đen đoạn văn bản trong sách để tạo highlight."
              : "Không có highlight nào khớp bộ lọc."}
          </p>
        ) : (
          filtered.map((h) => {
            const c = colorMap.get(h.color);
            return (
              <div
                key={h.id}
                role="button"
                tabIndex={0}
                onClick={() => onJump(h.cfiRange)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onJump(h.cfiRange);
                  }
                }}
                className="group cursor-pointer rounded-lg border border-current/15 p-3 transition-colors hover:bg-black/5 dark:hover:bg-white/5"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: c?.hex ?? "#FDE047" }}
                    />
                    <span className="truncate text-[11px] font-medium opacity-80">
                      {c?.label ?? h.color}
                    </span>
                    <span className="text-[10px] opacity-50">
                      · {STYLE_LABELS[h.style] ?? h.style}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label="Xoá highlight"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(h.id);
                    }}
                    className="rounded p-1 text-red-500 opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <blockquote
                  style={{ borderLeftColor: c?.hex ?? "#FDE047" }}
                  className="line-clamp-4 border-l-2 pl-2.5 text-xs leading-relaxed"
                >
                  {h.quote || "(Đoạn đánh dấu)"}
                </blockquote>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] opacity-60">
                    {h.chapter || "Không rõ chương"}
                  </span>

                  {/* Quick color dots on hover */}
                  <div
                    className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {colorLabels.map((opt) => (
                      <button
                        key={opt.color}
                        type="button"
                        title={`Đổi sang ${opt.label}`}
                        onClick={() => onChangeColor(h.id, opt.color)}
                        style={{ backgroundColor: opt.hex }}
                        className={`h-3 w-3 rounded-full border border-black/15 ${
                          h.color === opt.color ? "ring-1 ring-blue-500" : ""
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}


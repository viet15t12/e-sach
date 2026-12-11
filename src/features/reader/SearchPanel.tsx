import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Search, X } from "lucide-react";
import type { FoliateSearchSubitem } from "@/features/reader/foliate";

export interface SearchGroup {
  label: string;
  subitems: FoliateSearchSubitem[];
}

interface SearchPanelProps {
  query: string;
  matchCase: boolean;
  matchWholeWords: boolean;
  searching: boolean;
  progress: number;
  groups: SearchGroup[];
  activeCfi: string | null;
  onQueryChange: (q: string) => void;
  onToggleMatchCase: () => void;
  onToggleMatchWholeWords: () => void;
  onSubmitSearch: () => void;
  onClearSearch: () => void;
  onSelectMatch: (cfi: string) => void;
  onClose: () => void;
  style?: React.CSSProperties;
}

export function SearchPanel({
  query,
  matchCase,
  matchWholeWords,
  searching,
  progress,
  groups,
  activeCfi,
  onQueryChange,
  onToggleMatchCase,
  onToggleMatchWholeWords,
  onSubmitSearch,
  onClearSearch,
  onSelectMatch,
  onClose,
  style,
}: SearchPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const flatMatches = useMemo(() => {
    const out: FoliateSearchSubitem[] = [];
    for (const g of groups) {
      for (const item of g.subitems) out.push(item);
    }
    return out;
  }, [groups]);

  const activeIndex = useMemo(
    () => (activeCfi ? flatMatches.findIndex((m) => m.cfi === activeCfi) : -1),
    [flatMatches, activeCfi],
  );

  const stepMatch = (delta: 1 | -1) => {
    if (flatMatches.length === 0) return;
    const nextIdx =
      activeIndex < 0
        ? delta > 0
          ? 0
          : flatMatches.length - 1
        : (activeIndex + delta + flatMatches.length) % flatMatches.length;
    onSelectMatch(flatMatches[nextIdx].cfi);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setHasSearched(true);
    onSubmitSearch();
  };

  return (
    <aside
      style={style}
      className="flex h-full w-80 shrink-0 flex-col border-l"
    >
      <div className="flex items-center justify-between border-b px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <Search className="h-4 w-4 opacity-75" />
          <span className="text-sm font-semibold">Tìm trong sách</span>
        </div>
        <button
          type="button"
          aria-label="Đóng tìm kiếm"
          onClick={onClose}
          className="rounded p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search Form */}
      <form onSubmit={handleSubmit} className="space-y-2 border-b p-3">
        <div className="relative flex items-center">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Nhập từ khoá rồi nhấn Enter..."
            className="h-8 w-full rounded-md border border-current/20 bg-transparent pr-14 pl-2.5 text-xs outline-none focus:border-blue-500"
          />
          {query && (
            <button
              type="button"
              aria-label="Xoá từ khoá"
              onClick={() => {
                setHasSearched(false);
                onClearSearch();
                inputRef.current?.focus();
              }}
              className="absolute right-8 rounded p-1 opacity-60 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Tìm kiếm"
            className="absolute right-1.5 rounded p-1 opacity-75 hover:opacity-100"
          >
            {searching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Options & Prev/Next */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              title="Phân biệt chữ hoa / thường"
              onClick={onToggleMatchCase}
              className={`rounded border px-1.5 py-0.5 font-mono ${
                matchCase
                  ? "border-blue-500 bg-blue-500/15 font-semibold"
                  : "border-current/20 opacity-70 hover:opacity-100"
              }`}
            >
              Aa
            </button>
            <button
              type="button"
              title="Khớp nguyên từ"
              onClick={onToggleMatchWholeWords}
              className={`rounded border px-1.5 py-0.5 ${
                matchWholeWords
                  ? "border-blue-500 bg-blue-500/15 font-semibold"
                  : "border-current/20 opacity-70 hover:opacity-100"
              }`}
            >
              Nguyên từ
            </button>
          </div>

          {flatMatches.length > 0 && (
            <div className="flex items-center gap-1">
              <span className="tabular-nums opacity-70">
                {activeIndex >= 0 ? `${activeIndex + 1}/` : ""}
                {flatMatches.length}
              </span>
              <button
                type="button"
                aria-label="Kết quả trước"
                onClick={() => stepMatch(-1)}
                className="rounded border border-current/20 p-0.5 hover:bg-black/5"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Kết quả tiếp theo"
                onClick={() => stepMatch(1)}
                className="rounded border border-current/20 p-0.5 hover:bg-black/5"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {searching && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-current/10">
            <div
              className="h-full bg-blue-500 transition-all"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}
      </form>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {flatMatches.length === 0 ? (
          <p className="py-8 text-center text-xs opacity-65">
            {searching
              ? "Đang tìm kiếm trong toàn bộ sách..."
              : hasSearched && query.trim()
                ? "Không tìm thấy kết quả nào."
                : "Nhập từ khoá để tìm kiếm toàn văn trong cuốn sách này."}
          </p>
        ) : (
          groups.map((group, gIdx) => (
            <div key={`${group.label}-${gIdx}`} className="space-y-1">
              {group.label && (
                <p className="px-1.5 text-[11px] font-semibold opacity-65 truncate">
                  {group.label} ({group.subitems.length})
                </p>
              )}
              {group.subitems.map((item, idx) => {
                const isActive = activeCfi === item.cfi;
                return (
                  <button
                    key={`${item.cfi}-${idx}`}
                    type="button"
                    onClick={() => onSelectMatch(item.cfi)}
                    className={`w-full rounded-md border p-2 text-left text-xs leading-relaxed transition-colors ${
                      isActive
                        ? "border-blue-500 bg-blue-500/10"
                        : "border-current/10 hover:bg-black/5 dark:hover:bg-white/5"
                    }`}
                  >
                    <span className="opacity-75">{item.excerpt.pre}</span>
                    <mark className="rounded bg-amber-300/70 px-0.5 font-semibold text-inherit dark:bg-amber-500/40">
                      {item.excerpt.match}
                    </mark>
                    <span className="opacity-75">{item.excerpt.post}</span>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}


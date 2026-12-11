import { X } from "lucide-react";
import type { FoliateTocItem } from "@/features/reader/foliate";

interface TocSidebarProps {
  items: FoliateTocItem[];
  activeHref: string | null;
  onSelect: (href: string) => void;
  onClose: () => void;
  style?: React.CSSProperties;
}

export function TocSidebar({
  items,
  activeHref,
  onSelect,
  onClose,
  style,
}: TocSidebarProps) {
  return (
    <aside
      style={style}
      className="flex h-full w-72 shrink-0 flex-col border-r"
    >
      <div className="flex items-center justify-between border-b px-4 py-3">
        <span className="text-sm font-semibold">Mục lục</span>
        <button
          type="button"
          aria-label="Đóng mục lục"
          onClick={onClose}
          className="rounded p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {items.length === 0 ? (
          <p className="px-2 py-4 text-xs opacity-65">Sách này không có mục lục.</p>
        ) : (
          <TocList items={items} activeHref={activeHref} depth={0} onSelect={onSelect} />
        )}
      </div>
    </aside>
  );
}

function TocList({
  items,
  activeHref,
  depth,
  onSelect,
}: {
  items: FoliateTocItem[];
  activeHref: string | null;
  depth: number;
  onSelect: (href: string) => void;
}) {
  return (
    <ul className="space-y-0.5">
      {items.map((item, idx) => {
        const isActive = Boolean(activeHref && item.href === activeHref);
        return (
          <li key={`${item.href}-${idx}`}>
            <button
              type="button"
              onClick={() => onSelect(item.href)}
              style={{ paddingLeft: `${8 + depth * 14}px` }}
              className={`w-full rounded-md border-l-2 px-2 py-1.5 text-left text-sm transition-colors ${
                isActive
                  ? "border-orange-500 bg-orange-500/15 font-semibold text-orange-600 dark:text-orange-400"
                  : "border-transparent opacity-85 hover:border-orange-400 hover:bg-orange-500/15 hover:text-orange-600 hover:opacity-100 dark:hover:text-orange-400"
              }`}
            >
              <span className="line-clamp-2">{item.label.trim() || "Chương"}</span>
            </button>
            {item.subitems && item.subitems.length > 0 && (
              <TocList
                items={item.subitems}
                activeHref={activeHref}
                depth={depth + 1}
                onSelect={onSelect}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}


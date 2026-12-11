import { useEffect, useMemo, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  BookOpen,
  FolderPlus,
  FolderTree,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookCategoryModal } from "@/features/library/BookCategoryModal";
import {
  CategoryTree,
  getCategoryPathLabel,
  getDescendantIds,
  type CategorySelection,
} from "@/features/library/CategoryTree";
import {
  api,
  isTauriRuntime,
  resolveCoverUrl,
  type Book,
  type BookStatus,
  type ImportResult,
} from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";

type SortKey = "recent" | "title" | "author" | "added";
type StatusFilter = "all" | BookStatus;
type ViewMode = "grid" | "list";

const STATUS_LABELS: Record<BookStatus, string> = {
  unread: "Chưa đọc",
  reading: "Đang đọc",
  finished: "Đã đọc",
};

export function LibraryView() {
  const books = useAppStore((s) => s.books);
  const categories = useAppStore((s) => s.categories);
  const importing = useAppStore((s) => s.importing);
  const importPaths = useAppStore((s) => s.importPaths);
  const deleteBook = useAppStore((s) => s.deleteBook);
  const updateBookStatus = useAppStore((s) => s.updateBookStatus);
  const createCategory = useAppStore((s) => s.createCategory);
  const updateCategory = useAppStore((s) => s.updateCategory);
  const deleteCategory = useAppStore((s) => s.deleteCategory);
  const setBookCategories = useAppStore((s) => s.setBookCategories);
  const openBook = useAppStore((s) => s.openBook);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedCategory, setSelectedCategory] = useState<CategorySelection>("all");
  const [sortBy, setSortBy] = useState<SortKey>("recent");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [categorizingBook, setCategorizingBook] = useState<Book | null>(null);

  // Listen for native Tauri drag-and-drop of .epub files or folders
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;

    void getCurrentWebview()
      .onDragDropEvent(async (event) => {
        if (event.payload.type === "over") {
          setIsDragging(true);
        } else if (event.payload.type === "drop") {
          setIsDragging(false);
          const paths = event.payload.paths;
          if (paths.length > 0) {
            const res = await importPaths(paths);
            if (res) showImportNotice(res);
          }
        } else {
          setIsDragging(false);
        }
      })
      .then((fn) => {
        unlisten = fn;
      });

    return () => {
      unlisten?.();
    };
  }, [importPaths]);

  const showImportNotice = (res: ImportResult) => {
    const parts: string[] = [];
    if (res.added.length > 0) parts.push(`Đã thêm ${res.added.length} sách`);
    if (res.skipped > 0) parts.push(`bỏ qua ${res.skipped} sách đã có`);
    if (res.errors.length > 0) parts.push(`${res.errors.length} lỗi`);
    if (parts.length === 0) parts.push("Không tìm thấy file .epub hợp lệ");
    setNotice(parts.join(" · "));
  };

  const handlePickFiles = async () => {
    if (!isTauriRuntime()) {
      setNotice("Chức năng thêm sách cần chạy trong ứng dụng Tauri desktop.");
      return;
    }
    const paths = await api.pickEpubFiles();
    if (paths.length === 0) return;
    const res = await importPaths(paths);
    if (res) showImportNotice(res);
  };

  const handlePickFolder = async () => {
    if (!isTauriRuntime()) {
      setNotice("Chức năng thêm thư mục cần chạy trong ứng dụng Tauri desktop.");
      return;
    }
    const paths = await api.pickFolder();
    if (paths.length === 0) return;
    const res = await importPaths(paths);
    if (res) showImportNotice(res);
  };

  const handleDelete = async (e: React.MouseEvent, book: Book) => {
    e.stopPropagation();
    const label = book.title ?? "cuốn sách này";
    if (!window.confirm(`Xoá "${label}" khỏi thư viện?`)) return;
    await deleteBook(book.id);
  };

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeCatIds =
      selectedCategory !== "all" && selectedCategory !== "uncategorized"
        ? getDescendantIds(categories, selectedCategory)
        : null;

    const list = books.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (selectedCategory === "uncategorized" && (b.categoryIds?.length ?? 0) > 0) {
        return false;
      }
      if (activeCatIds && !(b.categoryIds ?? []).some((cid) => activeCatIds.has(cid))) {
        return false;
      }
      if (!q) return true;
      const title = (b.title ?? "").toLowerCase();
      const author = (b.author ?? "").toLowerCase();
      return title.includes(q) || author.includes(q);
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "title":
          return (a.title ?? "").localeCompare(b.title ?? "", "vi");
        case "author":
          return (a.author ?? "").localeCompare(b.author ?? "", "vi");
        case "added":
          return b.addedAt - a.addedAt;
        case "recent":
        default:
          return (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt);
      }
    });
  }, [books, categories, query, statusFilter, selectedCategory, sortBy]);

  return (
    <section className="relative space-y-5">
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs">
          <div className="rounded-xl border-2 border-dashed border-primary bg-card px-10 py-8 text-center shadow-lg">
            <BookOpen className="mx-auto mb-2 h-10 w-10 text-primary" />
            <p className="text-base font-semibold">Thả file .epub hoặc thư mục vào đây</p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Thư viện</h1>
          <p className="text-sm text-muted-foreground">
            {books.length} sách trong thư viện cục bộ
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void handlePickFolder()} disabled={importing}>
            <FolderPlus className="h-4 w-4" />
            <span>Thêm thư mục</span>
          </Button>
          <Button size="sm" onClick={() => void handlePickFiles()} disabled={importing}>
            <Plus className="h-4 w-4" />
            <span>{importing ? "Đang nhập..." : "Thêm sách"}</span>
          </Button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-md border bg-card px-4 py-2 text-sm">
          <span>{notice}</span>
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setNotice(null)}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Toolbar: Search, Status Filter, Sort, View Toggle */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên sách hoặc tác giả..."
            className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-9 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="flex items-center rounded-md border bg-card p-0.5 text-xs">
          {(["all", "unread", "reading", "finished"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded px-2.5 py-1.5 font-medium transition-colors ${
                statusFilter === st
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {st === "all" ? "Tất cả" : STATUS_LABELS[st]}
            </button>
          ))}
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          aria-label="Sắp xếp sách"
          className="h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="recent">Gần đọc nhất</option>
          <option value="title">Tên sách (A–Z)</option>
          <option value="author">Tác giả (A–Z)</option>
          <option value="added">Ngày thêm mới nhất</option>
        </select>

        <div className="flex items-center rounded-md border bg-card p-0.5">
          <button
            type="button"
            aria-label="Dạng lưới"
            onClick={() => setViewMode("grid")}
            className={`rounded p-1.5 ${
              viewMode === "grid" ? "bg-secondary text-foreground" : "text-muted-foreground"
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Dạng danh sách"
            onClick={() => setViewMode("list")}
            className={`rounded p-1.5 ${
              viewMode === "list" ? "bg-secondary text-foreground" : "text-muted-foreground"
            }`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Area: Multi-level Category Tree + Book Grid/List */}
      <div className="flex flex-col gap-5 lg:flex-row">
        <CategoryTree
          categories={categories}
          books={books}
          selected={selectedCategory}
          onSelect={setSelectedCategory}
          onCreateCategory={async (name, parentId) => {
            await createCategory({ name, parentId });
          }}
          onRenameCategory={async (id, name) => {
            await updateCategory({ id, name });
          }}
          onDeleteCategory={deleteCategory}
        />

        <div className="min-w-0 flex-1">
          {filteredBooks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-card p-12 text-center">
              <BookOpen className="mb-3 h-10 w-10 text-muted-foreground" />
              <p className="font-medium">
                {books.length === 0
                  ? "Chưa có sách nào trong thư viện"
                  : "Không tìm thấy sách phù hợp"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {books.length === 0
                  ? 'Bấm "Thêm sách" hoặc kéo thả file .epub vào cửa sổ để bắt đầu đọc.'
                  : "Thử thay đổi từ khoá tìm kiếm, danh mục hoặc bộ lọc trạng thái."}
              </p>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {filteredBooks.map((book) => (
                <BookGridCard
                  key={book.id}
                  book={book}
                  categoryLabels={(book.categoryIds ?? []).map((cid) =>
                    getCategoryPathLabel(categories, cid),
                  )}
                  onOpen={() => void openBook(book.id)}
                  onCategorize={(e) => {
                    e.stopPropagation();
                    setCategorizingBook(book);
                  }}
                  onChangeStatus={(status) => void updateBookStatus(book.id, status)}
                  onDelete={(e) => void handleDelete(e, book)}
                />
              ))}
            </div>
          ) : (
            <div className="divide-y rounded-lg border bg-card">
              {filteredBooks.map((book) => (
                <BookListRow
                  key={book.id}
                  book={book}
                  categoryLabels={(book.categoryIds ?? []).map((cid) =>
                    getCategoryPathLabel(categories, cid),
                  )}
                  onOpen={() => void openBook(book.id)}
                  onCategorize={(e) => {
                    e.stopPropagation();
                    setCategorizingBook(book);
                  }}
                  onChangeStatus={(status) => void updateBookStatus(book.id, status)}
                  onDelete={(e) => void handleDelete(e, book)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {categorizingBook && (
        <BookCategoryModal
          book={categorizingBook}
          categories={categories}
          onSave={(cids) => setBookCategories(categorizingBook.id, cids)}
          onCreateCategory={(name, parentId) => createCategory({ name, parentId })}
          onClose={() => setCategorizingBook(null)}
        />
      )}
    </section>
  );
}

function BookGridCard({
  book,
  categoryLabels,
  onOpen,
  onCategorize,
  onChangeStatus,
  onDelete,
}: {
  book: Book;
  categoryLabels: string[];
  onOpen: () => void;
  onCategorize: (e: React.MouseEvent) => void;
  onChangeStatus: (status: BookStatus) => void;
  onDelete: (e: React.MouseEvent) => void;
}) {
  const coverUrl = resolveCoverUrl(book.coverPath);
  const pct = Math.round((book.progressPercent ?? 0) * 100);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-card transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-muted">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={book.title ?? "Bìa sách"}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
            <BookOpen className="mb-2 h-8 w-8 text-muted-foreground" />
            <span className="line-clamp-3 text-xs font-medium text-muted-foreground">
              {book.title ?? "Không có tiêu đề"}
            </span>
          </div>
        )}

        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            title="Phân loại sách"
            aria-label="Phân loại sách"
            onClick={onCategorize}
            className="rounded-md bg-background/90 p-1.5 text-muted-foreground hover:text-orange-500"
          >
            <FolderTree className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Xoá sách"
            aria-label="Xoá sách"
            onClick={onDelete}
            className="rounded-md bg-background/90 p-1.5 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Progress bar at bottom of cover */}
        <div className="absolute right-0 bottom-0 left-0 h-1 bg-black/20">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 text-sm font-medium leading-snug">
          {book.title ?? "Không có tiêu đề"}
        </p>
        <p className="line-clamp-1 text-xs text-muted-foreground">
          {book.author ?? "Không rõ tác giả"}
        </p>
        {categoryLabels.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {categoryLabels.slice(0, 2).map((lbl) => (
              <span
                key={lbl}
                className="max-w-full truncate rounded bg-orange-500/10 px-1.5 py-0.5 text-[10px] font-medium text-orange-600 dark:text-orange-400"
              >
                {lbl}
              </span>
            ))}
            {categoryLabels.length > 2 && (
              <span className="text-[10px] text-muted-foreground">
                +{categoryLabels.length - 2}
              </span>
            )}
          </div>
        )}
        <div className="mt-auto flex items-center justify-between pt-2 text-[11px] text-muted-foreground">
          <select
            value={book.status}
            aria-label="Trạng thái đọc"
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              onChangeStatus(e.target.value as BookStatus);
            }}
            className="rounded bg-transparent py-0.5 text-[11px] outline-none hover:text-foreground cursor-pointer"
          >
            <option value="unread">Chưa đọc</option>
            <option value="reading">Đang đọc</option>
            <option value="finished">Đã đọc</option>
          </select>
          <span className="tabular-nums">{pct}%</span>
        </div>
      </div>
    </div>
  );
}

function BookListRow({
  book,
  categoryLabels,
  onOpen,
  onCategorize,
  onChangeStatus,
  onDelete,
}: {
  book: Book;
  categoryLabels: string[];
  onOpen: () => void;
  onCategorize: (e: React.MouseEvent) => void;
  onChangeStatus: (status: BookStatus) => void;
  onDelete: (e: React.MouseEvent) => void;
}) {
  const coverUrl = resolveCoverUrl(book.coverPath);
  const pct = Math.round((book.progressPercent ?? 0) * 100);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className="flex cursor-pointer items-center gap-4 p-3 transition-colors hover:bg-accent/50"
    >
      <div className="h-14 w-10 shrink-0 overflow-hidden rounded bg-muted">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={book.title ?? "Bìa sách"}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{book.title ?? "Không có tiêu đề"}</p>
        <p className="truncate text-xs text-muted-foreground">
          {book.author ?? "Không rõ tác giả"}
        </p>
        {categoryLabels.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {categoryLabels.map((lbl) => (
              <span
                key={lbl}
                className="rounded bg-orange-500/10 px-1.5 py-0.5 text-[10px] font-medium text-orange-600 dark:text-orange-400"
              >
                {lbl}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <select
          value={book.status}
          aria-label="Trạng thái đọc"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            e.stopPropagation();
            onChangeStatus(e.target.value as BookStatus);
          }}
          className="hidden sm:inline rounded border border-input bg-background px-2 py-1 text-xs outline-none cursor-pointer"
        >
          <option value="unread">Chưa đọc</option>
          <option value="reading">Đang đọc</option>
          <option value="finished">Đã đọc</option>
        </select>
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <span className="w-8 text-right tabular-nums">{pct}%</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          title="Phân loại sách"
          aria-label="Phân loại sách"
          onClick={onCategorize}
        >
          <FolderTree className="h-4 w-4 hover:text-orange-500" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Xoá sách" onClick={onDelete}>
          <Trash2 className="h-4 w-4 hover:text-destructive" />
        </Button>
      </div>
    </div>
  );
}

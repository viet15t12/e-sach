// Cây thư mục ảo kiểu trình quản lý file: mục đặc biệt, lồng nhiều cấp,
// tạo/đổi tên/xoá inline và kéo thả sắp xếp file & thư mục con.

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderOpen,
  FolderPlus,
  FolderUp,
  HardDrive,
  Inbox,
  Pencil,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { type PdfDocument, type PdfFolder } from "@/lib/pdfApi";
import { type PdfNavView } from "@/store/usePdfStore";
import { DRAG_DOC_MIME, DRAG_FOLDER_MIME, FolderSvg } from "./PdfIcons";

interface FolderNode extends PdfFolder {
  children: FolderNode[];
}

function buildFolderTree(folders: PdfFolder[]): FolderNode[] {
  const map = new Map<string, FolderNode>();
  for (const f of folders) {
    map.set(f.id, { ...f, children: [] });
  }
  const roots: FolderNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

interface VirtualFolderTreeProps {
  folders: PdfFolder[];
  documents: PdfDocument[];
  activeView: PdfNavView;
  activeFolderId: string | null;
  expanded: Record<string, boolean>;
  onToggleExpand: (id: string) => void;
  onSelectSpecialView: (view: Exclude<PdfNavView, "folder">) => void;
  onSelectFolder: (id: string) => void;
  onCreateFolder: (name: string, parentId: string | null) => Promise<void>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onDeleteFolder: (id: string) => Promise<void>;
  onMoveDocument: (docId: string, folderId: string | null) => Promise<void>;
  onMoveFolder: (folderId: string, parentId: string | null) => Promise<void>;
}

export function VirtualFolderTree({
  folders,
  documents,
  activeView,
  activeFolderId,
  expanded,
  onToggleExpand,
  onSelectSpecialView,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveDocument,
  onMoveFolder,
}: VirtualFolderTreeProps) {
  const [creatingParentId, setCreatingParentId] = useState<string | null | undefined>(undefined);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [folderMenu, setFolderMenu] = useState<{ folder: PdfFolder; x: number; y: number } | null>(
    null,
  );

  useEffect(() => {
    if (!folderMenu) return;
    const close = () => setFolderMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [folderMenu]);

  const tree = useMemo(() => buildFolderTree(folders), [folders]);

  const folderMap = useMemo(() => {
    const m = new Map<string, PdfFolder>();
    for (const f of folders) m.set(f.id, f);
    return m;
  }, [folders]);

  // Đếm số lượng tài liệu cho từng mục đặc biệt và từng thư mục
  const counts = useMemo(() => {
    const byFolder = new Map<string, number>();
    let recent = 0;
    let favorites = 0;
    let uncategorized = 0;

    for (const d of documents) {
      if (d.lastOpenedAt) recent += 1;
      if (d.isFavorite) favorites += 1;
      if (!d.folderId) {
        uncategorized += 1;
      } else {
        byFolder.set(d.folderId, (byFolder.get(d.folderId) ?? 0) + 1);
      }
    }
    return { total: documents.length, recent, favorites, uncategorized, byFolder };
  }, [documents]);

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const parentId = creatingParentId === undefined ? null : creatingParentId;
    await onCreateFolder(trimmed, parentId);
    setNewFolderName("");
    setCreatingParentId(undefined);
  }

  async function submitRename(e: React.FormEvent, id: string) {
    e.preventDefault();
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    await onRenameFolder(id, trimmed);
    setRenamingId(null);
    setRenameValue("");
  }

  function handleDragOver(e: React.DragEvent, targetKey: string) {
    const types = e.dataTransfer.types;
    if (types.includes(DRAG_DOC_MIME) || types.includes(DRAG_FOLDER_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (dropTarget !== targetKey) setDropTarget(targetKey);
    }
  }

  function handleDrop(e: React.DragEvent, targetFolderId: string | null) {
    e.preventDefault();
    setDropTarget(null);
    const docId = e.dataTransfer.getData(DRAG_DOC_MIME);
    if (docId) {
      void onMoveDocument(docId, targetFolderId);
      return;
    }
    const draggedFolderId = e.dataTransfer.getData(DRAG_FOLDER_MIME);
    if (draggedFolderId && draggedFolderId !== targetFolderId) {
      void onMoveFolder(draggedFolderId, targetFolderId);
    }
  }

  function renderTreeNodes(nodes: FolderNode[], depth = 0) {
    return nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isExpanded = !!expanded[node.id];
      const isActive = activeView === "folder" && activeFolderId === node.id;
      const isDropping = dropTarget === node.id;
      const docCount = counts.byFolder.get(node.id) ?? 0;

      if (renamingId === node.id) {
        return (
          <li key={node.id} style={{ paddingLeft: `${depth * 14 + 6}px` }} className="py-0.5 pr-1">
            <form onSubmit={(e) => void submitRename(e, node.id)} className="flex items-center gap-1">
              <input
                autoFocus
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setRenamingId(null);
                }}
                className="min-w-0 flex-1 rounded border border-input bg-background px-1.5 py-0.5 text-xs outline-none focus:ring-1 focus:ring-ring"
              />
              <button
                type="submit"
                className="rounded p-1 text-emerald-600 hover:bg-accent"
                title="Lưu"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRenamingId(null)}
                className="rounded p-1 text-muted-foreground hover:bg-accent"
                title="Huỷ"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          </li>
        );
      }

      return (
        <li key={node.id}>
          <div
            draggable
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setFolderMenu({
                folder: node,
                x: Math.min(e.clientX, window.innerWidth - 210),
                y: Math.min(e.clientY, window.innerHeight - 220),
              });
            }}
            onDragStart={(e) => {
              e.dataTransfer.setData(DRAG_FOLDER_MIME, node.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => handleDragOver(e, node.id)}
            onDragLeave={() => {
              if (dropTarget === node.id) setDropTarget(null);
            }}
            onDrop={(e) => handleDrop(e, node.id)}
            className={`group flex items-center gap-1 rounded-md px-1.5 py-1 text-sm transition-colors ${
              isDropping
                ? "bg-primary/15 ring-2 ring-primary"
                : isActive
                  ? "bg-secondary font-medium text-secondary-foreground"
                  : "text-foreground/85 hover:bg-accent hover:text-accent-foreground"
            }`}
            style={{ paddingLeft: `${depth * 14 + 6}px` }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(node.id);
              }}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-background/60 ${
                hasChildren ? "opacity-75 hover:opacity-100" : "invisible"
              }`}
              aria-label={isExpanded ? "Thu gọn" : "Mở rộng"}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectFolder(node.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <FolderSvg open={isActive || isExpanded} className="h-4 w-4 shrink-0" />
              <span className="truncate">{node.name}</span>
            </button>

            {confirmDeleteId === node.id ? (
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDeleteId(null);
                    void onDeleteFolder(node.id);
                  }}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-destructive hover:bg-destructive/15"
                  title="Xác nhận xoá (file bên trong chuyển về Chưa phân loại)"
                >
                  Xoá
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDeleteId(null);
                  }}
                  className="rounded p-0.5 text-muted-foreground hover:bg-background/60"
                  title="Huỷ"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <>
                {docCount > 0 && (
                  <span className="shrink-0 text-[11px] text-muted-foreground group-hover:hidden">
                    {docCount}
                  </span>
                )}
                <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCreatingParentId(node.id);
                      setNewFolderName("");
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:bg-background/60 hover:text-foreground"
                    title="Tạo thư mục con"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenamingId(node.id);
                      setRenameValue(node.name);
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:bg-background/60 hover:text-foreground"
                    title="Đổi tên thư mục"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDeleteId(node.id);
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                    title="Xoá thư mục"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>

          {hasChildren && isExpanded && (
            <ul className="ml-3 border-l border-border/60 pl-0.5">
              {renderTreeNodes(node.children, depth + 1)}
            </ul>
          )}
        </li>
      );
    });
  }

  const creatingParentName =
    creatingParentId && folderMap.get(creatingParentId)
      ? folderMap.get(creatingParentId)!.name
      : "Gốc";

  const specialItems: {
    id: Exclude<PdfNavView, "folder">;
    label: string;
    icon: typeof HardDrive;
    iconClass: string;
    count: number;
    droppable?: boolean;
  }[] = [
    {
      id: "all",
      label: "Tất cả tài liệu",
      icon: HardDrive,
      iconClass: "text-sky-500",
      count: counts.total,
    },
    {
      id: "recent",
      label: "Mở gần đây",
      icon: Clock,
      iconClass: "text-indigo-500",
      count: counts.recent,
    },
    {
      id: "favorites",
      label: "Yêu thích",
      icon: Star,
      iconClass: "text-amber-500",
      count: counts.favorites,
    },
    {
      id: "uncategorized",
      label: "Chưa phân loại",
      icon: Inbox,
      iconClass: "text-muted-foreground",
      count: counts.uncategorized,
      droppable: true,
    },
  ];

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border pr-3">
      {/* Mục đặc biệt */}
      <ul className="flex flex-col gap-0.5">
        {specialItems.map(({ id, label, icon: Icon, iconClass, count, droppable }) => {
          const isActive = activeView === id;
          const isDropping = droppable && dropTarget === "__uncategorized__";
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelectSpecialView(id)}
                onDragOver={droppable ? (e) => handleDragOver(e, "__uncategorized__") : undefined}
                onDragLeave={
                  droppable
                    ? () => {
                        if (dropTarget === "__uncategorized__") setDropTarget(null);
                      }
                    : undefined
                }
                onDrop={droppable ? (e) => handleDrop(e, null) : undefined}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                  isDropping
                    ? "bg-primary/15 ring-2 ring-primary"
                    : isActive
                      ? "bg-secondary font-medium text-secondary-foreground"
                      : "text-foreground/85 hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} />
                <span className="flex-1 truncate">{label}</span>
                {count > 0 && (
                  <span className="text-[11px] text-muted-foreground">{count}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="my-2.5 border-t border-border/70" />

      {/* Header cây thư mục ảo (cũng là vùng thả để đưa thư mục con về cấp gốc) */}
      <div
        onDragOver={(e) => handleDragOver(e, "__root__")}
        onDragLeave={() => {
          if (dropTarget === "__root__") setDropTarget(null);
        }}
        onDrop={(e) => handleDrop(e, null)}
        className={`mb-1.5 flex items-center justify-between rounded px-1.5 py-0.5 transition-colors ${
          dropTarget === "__root__" ? "bg-primary/15 ring-2 ring-primary" : ""
        }`}
      >
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Thư mục ảo
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          title={
            activeView === "folder" && activeFolderId && folderMap.get(activeFolderId)
              ? `Tạo thư mục con trong "${folderMap.get(activeFolderId)!.name}"`
              : "Tạo thư mục gốc mới"
          }
          onClick={() => {
            setCreatingParentId(
              creatingParentId !== undefined
                ? undefined
                : activeView === "folder"
                  ? activeFolderId
                  : null,
            );
            setNewFolderName("");
          }}
        >
          <FolderPlus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {creatingParentId !== undefined && (
        <form
          onSubmit={(e) => void submitCreate(e)}
          className="mb-2.5 rounded-md border border-border bg-muted/30 p-2"
        >
          <div className="mb-1.5 truncate text-[11px] text-muted-foreground">
            Trong: <span className="font-medium text-foreground">{creatingParentName}</span>
          </div>
          <input
            autoFocus
            type="text"
            placeholder="Tên thư mục mới…"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreatingParentId(undefined);
                setNewFolderName("");
              }
            }}
            className="mb-2 w-full rounded border border-input bg-background px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring"
          />
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => {
                setCreatingParentId(undefined);
                setNewFolderName("");
              }}
            >
              Huỷ
            </Button>
            <Button type="submit" size="sm" className="h-6 px-2.5 text-xs">
              Tạo
            </Button>
          </div>
        </form>
      )}

      {/* Cây thư mục đệ quy */}
      <nav className="flex-1 overflow-y-auto">
        {tree.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            Chưa có thư mục. Bấm biểu tượng <FolderPlus className="inline h-3 w-3" /> để tạo.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">{renderTreeNodes(tree)}</ul>
        )}
      </nav>

      {/* Menu chuột phải cho thư mục ảo */}
      {folderMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: folderMenu.x, top: folderMenu.y }}
          className="fixed z-50 w-48 rounded-lg border border-border bg-popover p-1 text-xs text-popover-foreground shadow-xl"
        >
          <button
            type="button"
            onClick={() => {
              onSelectFolder(folderMenu.folder.id);
              setFolderMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
            <span>Mở thư mục</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingParentId(folderMenu.folder.id);
              setNewFolderName("");
              setFolderMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <FolderPlus className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Tạo thư mục con</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRenamingId(folderMenu.folder.id);
              setRenameValue(folderMenu.folder.name);
              setFolderMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
          >
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Đổi tên thư mục</span>
          </button>
          {folderMenu.folder.parentId && (
            <button
              type="button"
              onClick={() => {
                void onMoveFolder(folderMenu.folder.id, null);
                setFolderMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
            >
              <FolderUp className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Đưa ra cấp gốc</span>
            </button>
          )}
          <div className="my-1 border-t border-border/70" />
          <button
            type="button"
            onClick={() => {
              void onDeleteFolder(folderMenu.folder.id);
              setFolderMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-destructive hover:bg-destructive/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Xoá thư mục</span>
          </button>
        </div>
      )}
    </aside>
  );
}


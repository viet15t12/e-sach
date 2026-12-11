import { StickyNote } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

export function NotesView() {
  const colorLabels = useAppStore((s) => s.colorLabels);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Highlight &amp; Ghi chú</h1>
        <p className="text-sm text-muted-foreground">
          Bảng màu highlight mặc định đã được khởi tạo trong SQLite (M2–M3).
        </p>
      </div>

      <div className="rounded-lg border bg-card p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium">
          <StickyNote className="h-4 w-4 text-muted-foreground" />
          <span>Bảng màu highlight mặc định ({colorLabels.length})</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {colorLabels.map((item) => (
            <div
              key={item.color}
              className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm"
            >
              <span
                className="h-4 w-4 shrink-0 rounded-full border"
                style={{ backgroundColor: item.hex }}
              />
              <span className="font-medium">{item.label}</span>
              <span className="ml-auto font-mono text-xs text-muted-foreground">{item.color}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}


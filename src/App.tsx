import { useEffect } from "react";
import { BookMarked, Library, Moon, Settings, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LibraryView } from "@/features/library/LibraryView";
import { NotesView } from "@/features/notes/NotesView";
import { ReaderView } from "@/features/reader/ReaderView";
import { SettingsView } from "@/features/settings/SettingsView";
import { useAppStore, type NavSection } from "@/store/useAppStore";

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Library }[] = [
  { id: "library", label: "Thư viện", icon: Library },
  { id: "notes", label: "Ghi chú", icon: BookMarked },
  { id: "settings", label: "Cài đặt", icon: Settings },
];

export default function App() {
  const activeSection = useAppStore((s) => s.activeSection);
  const activeBookId = useAppStore((s) => s.activeBookId);
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const error = useAppStore((s) => s.error);
  const clearError = useAppStore((s) => s.clearError);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  if (activeBookId) {
    return <ReaderView bookId={activeBookId} />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <aside className="flex w-56 shrink-0 flex-col border-r bg-card p-3">
        <div className="mb-6 flex items-center justify-between px-2 pt-1">
          <span className="text-lg font-semibold tracking-tight">E-Sách</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Đổi giao diện sáng/tối"
            onClick={() => void setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant={activeSection === id ? "secondary" : "ghost"}
              className="justify-start"
              onClick={() => setActiveSection(id)}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </Button>
          ))}
        </nav>

        <div className="border-t px-2 pt-3 text-xs text-muted-foreground">
          M3 · Ghi chú, Bookmark &amp; Tag
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
            <span>{error}</span>
            <button type="button" className="text-xs underline" onClick={clearError}>
              Đóng
            </button>
          </div>
        )}
        {activeSection === "library" && <LibraryView />}
        {activeSection === "notes" && <NotesView />}
        {activeSection === "settings" && <SettingsView />}
      </main>
    </div>
  );
}

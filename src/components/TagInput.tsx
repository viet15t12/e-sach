import { useState } from "react";
import { Plus, X } from "lucide-react";

interface TagInputProps {
  tags: string[];
  suggestions?: string[];
  onChange: (nextTags: string[]) => void;
  compact?: boolean;
}

export function TagInput({
  tags,
  suggestions = [],
  onChange,
  compact = false,
}: TagInputProps) {
  const [draft, setDraft] = useState("");

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, "");
    if (!clean) return;
    if (!tags.includes(clean)) {
      onChange([...tags, clean]);
    }
    setDraft("");
  };

  const removeTag = (target: string) => {
    onChange(tags.filter((t) => t !== target));
  };

  const filteredSuggestions = draft.trim()
    ? suggestions
        .filter(
          (s) =>
            !tags.includes(s) &&
            s.toLowerCase().includes(draft.trim().toLowerCase()),
        )
        .slice(0, 4)
    : [];

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-1">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-black/10 px-2 py-0.5 text-[11px] dark:bg-white/15"
          >
            <span>#{tag}</span>
            <button
              type="button"
              aria-label={`Xoá tag ${tag}`}
              onClick={() => removeTag(tag)}
              className="opacity-65 hover:opacity-100"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}

        <div className="inline-flex items-center gap-0.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addTag(draft);
              }
            }}
            placeholder={compact ? "+ tag" : "Thêm tag..."}
            className="w-20 rounded border border-current/15 bg-transparent px-1.5 py-0.5 text-[11px] outline-none focus:w-28 focus:border-blue-500 transition-all"
          />
          {draft.trim() && (
            <button
              type="button"
              aria-label="Thêm tag"
              onClick={() => addTag(draft)}
              className="rounded p-0.5 opacity-75 hover:opacity-100"
            >
              <Plus className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {filteredSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {filteredSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addTag(s)}
              className="rounded border border-dashed border-current/25 px-1.5 py-0.5 text-[10px] opacity-75 hover:opacity-100"
            >
              + #{s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}


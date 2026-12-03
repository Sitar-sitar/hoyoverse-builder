import { uiDictionary } from "@/content/ui";
import { useLanguage } from "@/contexts/LanguageContext";
import { MAX_UID_LABEL_LENGTH, type UidHistoryEntry } from "@/lib/uidHistory";
import { cn } from "@/lib/utils";
import { Check, Copy, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

export type UidHistoryChipsProps = {
  entries: UidHistoryEntry[];
  activeUid?: string;
  onSelectUid: (uid: string) => void;
  onCopyUid: (uid: string) => void;
  onUpdateLabel: (uid: string, label: string) => void;
  onRemoveUid: (uid: string) => void;
};

export function UidHistoryChips({
  entries,
  activeUid,
  onSelectUid,
  onCopyUid,
  onUpdateLabel,
  onRemoveUid,
}: UidHistoryChipsProps) {
  const { language } = useLanguage();
  const copy = uiDictionary({
    recentUids: "ui.pages_Home.uidHistory.recentUids",
    copyUid: "ui.pages_Home.uidHistory.copyUid",
    editLabel: "ui.pages_Home.uidHistory.editLabel",
    removeEntry: "ui.pages_Home.uidHistory.removeEntry",
    labelPlaceholder: "ui.pages_Home.uidHistory.labelPlaceholder",
    saveLabel: "ui.pages_Home.uidHistory.saveLabel",
    cancelLabel: "ui.pages_Home.uidHistory.cancelLabel",
    moreActions: "ui.pages_Home.uidHistory.moreActions",
  })[language];

  const [menuUid, setMenuUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuUid) return;
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setMenuUid(null);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuUid(null);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuUid]);

  if (entries.length === 0) return null;

  function startEditing(entry: UidHistoryEntry) {
    setMenuUid(null);
    setEditingUid(entry.uid);
    setDraftLabel(entry.label ?? "");
  }

  function submitLabel(event: React.FormEvent, uid: string) {
    event.preventDefault();
    onUpdateLabel(uid, draftLabel);
    setEditingUid(null);
  }

  return (
    <div ref={containerRef} className="mt-3" data-testid="uid-history-chips">
      <p className="detail-mono text-[9px] text-stone-500">{copy.recentUids}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {entries.map((entry) => {
          const isEditing = editingUid === entry.uid;
          const isMenuOpen = menuUid === entry.uid;
          const isActive = activeUid === entry.uid;

          if (isEditing) {
            return (
              <form
                key={entry.uid}
                onSubmit={(event) => submitLabel(event, entry.uid)}
                className="flex items-center gap-1 border border-stone-400 bg-stone-50 px-2 py-1"
                data-testid={`uid-label-form-${entry.uid}`}
              >
                <input
                  type="text"
                  value={draftLabel}
                  maxLength={MAX_UID_LABEL_LENGTH}
                  onChange={(event) => setDraftLabel(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setEditingUid(null);
                    }
                  }}
                  placeholder={copy.labelPlaceholder}
                  aria-label={copy.labelPlaceholder}
                  autoFocus
                  className="w-32 bg-transparent text-xs text-stone-900 outline-none placeholder:text-stone-400"
                />
                <button
                  type="submit"
                  aria-label={copy.saveLabel}
                  className="inline-flex h-6 w-6 items-center justify-center text-emerald-800 hover:bg-stone-200"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={copy.cancelLabel}
                  onClick={() => setEditingUid(null)}
                  className="inline-flex h-6 w-6 items-center justify-center text-stone-600 hover:bg-stone-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            );
          }

          return (
            <div key={entry.uid} className="relative inline-flex items-stretch border border-stone-300 bg-stone-50/90">
              <button
                type="button"
                onClick={() => onSelectUid(entry.uid)}
                title={entry.label ? entry.uid : undefined}
                data-testid={`uid-chip-${entry.uid}`}
                className={cn(
                  "min-h-8 px-2.5 text-left font-mono text-[11px] transition-colors hover:bg-stone-200/70",
                  isActive ? "bg-stone-900 text-stone-50 hover:bg-stone-800" : "text-stone-800",
                )}
              >
                {entry.label || entry.uid}
              </button>
              <button
                type="button"
                aria-label={copy.moreActions}
                aria-expanded={isMenuOpen}
                onClick={() => setMenuUid(isMenuOpen ? null : entry.uid)}
                data-testid={`uid-chip-menu-${entry.uid}`}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border-l border-stone-300 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
              {isMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-20 mt-1 min-w-40 border border-stone-400 bg-stone-50 py-1 shadow-md"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => startEditing(entry)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-stone-800 hover:bg-stone-200/70"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {copy.editLabel}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuUid(null);
                      onCopyUid(entry.uid);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-stone-800 hover:bg-stone-200/70"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copy.copyUid}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuUid(null);
                      onRemoveUid(entry.uid);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {copy.removeEntry}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

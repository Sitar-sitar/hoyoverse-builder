import type { CatalogGameId } from "@/lib/catalogUrl";

export const OPEN_COMMAND_PALETTE_EVENT = "stellar-atelier:open-command-palette";
export const SELECT_UID_COMMAND_EVENT = "stellar-atelier:select-uid-command";

export type CommandUidSelection = {
  game: CatalogGameId;
  uid: string;
};

let pendingUidSelection: CommandUidSelection | null = null;

export function openCommandPalette() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
}

export function dispatchCommandUidSelection(selection: CommandUidSelection) {
  pendingUidSelection = selection;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<CommandUidSelection>(SELECT_UID_COMMAND_EVENT, { detail: selection }));
  }
}

export function consumePendingCommandUidSelection(): CommandUidSelection | null {
  const current = pendingUidSelection;
  pendingUidSelection = null;
  return current;
}

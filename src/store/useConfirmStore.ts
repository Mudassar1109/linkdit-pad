import { create } from "zustand";

interface ConfirmState {
  isOpen: boolean;
  message: string;
  tabId: string | null;
  resolve: ((action: "save" | "discard" | "cancel") => void) | null;
  show: (message: string, tabId?: string) => Promise<"save" | "discard" | "cancel">;
  close: () => void;
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  isOpen: false,
  message: "",
  tabId: null,
  resolve: null,

  show: (message: string, tabId?: string) => {
    if (get().isOpen) return Promise.resolve("cancel");
    return new Promise<"save" | "discard" | "cancel">((resolve) => {
      set({ isOpen: true, message, tabId: tabId ?? null, resolve });
    });
  },

  close: () => {
    set({ isOpen: false, message: "", tabId: null, resolve: null });
  },
}));

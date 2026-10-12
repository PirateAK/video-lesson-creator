/* Tool state, persisted in IndexedDB (survives reloads; data stays on this
 * machine/browser until exported). The instructor app's data is snapshotted
 * into the store at import time — read-only, never written back. */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";

import { mergeSlots, snapshotFromRaw, toSources, type RawSnapshot } from "./slots";
import type { AppSnapshot, Slot, SlotStatus } from "./types";

const idbStorage = {
  getItem: async (name: string) => (await idbGet(name)) ?? null,
  setItem: async (name: string, value: string) => {
    await idbSet(name, value);
  },
  removeItem: async (name: string) => {
    await idbDel(name);
  },
};

interface ToolState {
  seeded: boolean;
  snapshot: AppSnapshot | null;
  slots: Record<string, Slot>;
  selectedKey: string | null;
  boardOpen: boolean; // false = project view

  /** Dev seed: snapshot from the sibling instructor repo (see devData.ts). */
  seed: (courses: RawSnapshot["courses"], drafts: Record<string, string>, label: string) => void;
  importRaw: (raw: RawSnapshot, drafts: Record<string, string>, label: string) => void;
  addCustom: (title: string) => void;
  removeSlot: (key: string) => void;
  select: (key: string | null) => void;
  setStatus: (key: string, status: SlotStatus) => void;
  setNotes: (key: string, notes: string) => void;
  setScript: (key: string, text: string) => void;
  setPlan: (key: string, text: string) => void;
}

export const useStore = create<ToolState>()(
  persist(
    (set, get) => ({
      seeded: false,
      snapshot: null,
      slots: {},
      selectedKey: null,
      boardOpen: true,

      seed: (courses, drafts, label) => {
        if (get().seeded) return; // dev seed only fills an empty tool
        get().importRaw({ courses }, drafts, label);
      },

      importRaw: (raw, drafts, label) => {
        const sources = toSources(raw);
        set({
          seeded: true,
          snapshot: snapshotFromRaw(raw, label),
          slots: mergeSlots(get().slots, sources, raw, drafts),
          boardOpen: true,
        });
      },

      addCustom: (title) => {
        const key = `custom/${crypto.randomUUID()}`;
        set({
          slots: {
            ...get().slots,
            [key]: {
              key,
              custom: true,
              courseId: "custom",
              courseTitle: "Custom items",
              courseEmoji: "✨",
              lessonTitle: title,
              order: 0,
              videoUrl: "",
              scriptSource: "",
              scriptFromDraft: false,
              planSource: "",
              outlineSource: "",
              aiPrompts: "",
              draftName: null,
              status: "not_started",
              notes: "",
              scriptOverride: null,
              planOverride: null,
            },
          },
        });
      },

      removeSlot: (key) => {
        const slots = { ...get().slots };
        delete slots[key];
        const wasSelected = get().selectedKey === key;
        set({
          slots,
          selectedKey: wasSelected ? null : get().selectedKey,
          boardOpen: wasSelected ? true : get().boardOpen,
        });
      },

      select: (key) => set({ selectedKey: key, boardOpen: key === null }),

      setStatus: (key, status) => {
        const slot = get().slots[key];
        if (!slot) return;
        set({ slots: { ...get().slots, [key]: { ...slot, status } } });
      },

      setNotes: (key, notes) => {
        const slot = get().slots[key];
        if (!slot) return;
        set({ slots: { ...get().slots, [key]: { ...slot, notes } } });
      },

      setScript: (key, text) => {
        const slot = get().slots[key];
        if (!slot) return;
        set({ slots: { ...get().slots, [key]: { ...slot, scriptOverride: text } } });
      },

      setPlan: (key, text) => {
        const slot = get().slots[key];
        if (!slot) return;
        set({ slots: { ...get().slots, [key]: { ...slot, planOverride: text } } });
      },
    }),
    {
      name: "vlc-workspace",
      storage: createJSONStorage(() => idbStorage),
    },
  ),
);

/** The script actually used for recording: creator edits win over sources. */
export function effectiveScript(slot: Slot): string {
  return slot.scriptOverride ?? slot.scriptSource;
}

/** The plan actually used for cues: creator edits win over sources. */
export function effectivePlan(slot: Slot): string {
  return slot.planOverride ?? slot.planSource;
}

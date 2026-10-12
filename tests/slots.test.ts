import { describe, expect, it } from "vitest";
import {
  draftFor,
  isPlaceholderUrl,
  materializeSlot,
  mergeSlots,
  snapshotFromRaw,
  toSources,
} from "../src/lib/slots";

const RAW = {
  courses: [
    {
      id: "intermediate-class",
      title: "Intermediate Class",
      cover_emoji: "📈",
      lessons: [
        { id: "ic-1", title: "Manual Exposure in Practice", summary: "Summary for ic-1.", video_url: "https://x/friday.mp4" },
        { id: "ic-2", title: "Metering", summary: "Summary for ic-2.", video_url: "https://x/friday.mp4" },
      ],
    },
    {
      id: "beginner-class",
      title: "Beginner Class",
      cover_emoji: "🌱",
      lessons: [
        { id: "bc-1", title: "How a Camera Works", summary: "Summary for bc-1.", video_url: "https://x/friday.mp4" },
      ],
    },
  ],
};

const DRAFTS = {
  "intermediate-01-manual-exposure.md":
    "# Lesson 1\n\n## 3. NARRATION SCRIPT\nWelcome to lesson one.\n\n## 4. VISUAL AND SHOT PLAN\n- Talking head\n",
  "advanced-01-something.md": "# Other\n",
};

describe("work-list derivation", () => {
  it("snapshots counts and sources keep course order", () => {
    const snap = snapshotFromRaw(RAW as never, "test");
    expect(snap.courseCount).toBe(2);
    expect(snap.lessonCount).toBe(3);
    const sources = toSources(RAW as never);
    expect(sources.map((s) => `${s.courseId}:${s.order}`)).toEqual([
      "intermediate-class:1",
      "intermediate-class:2",
      "beginner-class:1",
    ]);
  });

  it("joins drafts by course prefix + zero-padded lesson order", () => {
    const ic2 = toSources(RAW as never)[1];
    expect(draftFor(ic2, DRAFTS)).toBeNull(); // ic-2 -> intermediate-02 (absent)
    const ic1 = toSources(RAW as never)[0];
    expect(draftFor(ic1, DRAFTS)).toBe("intermediate-01-manual-exposure.md");
  });

  it("materializes: draft narration wins, summary is the fallback", () => {
    const sources = toSources(RAW as never);
    const ic1 = materializeSlot(sources[0], "Summary for ic-1.", DRAFTS);
    expect(ic1.scriptSource).toContain("Welcome to lesson one");
    expect(ic1.scriptFromDraft).toBe(true);
    expect(ic1.planSource).toContain("Talking head");
    expect(ic1.draftName).toBe("intermediate-01-manual-exposure.md");

    const bc1 = materializeSlot(sources[2], "Summary for bc-1.", DRAFTS);
    expect(bc1.scriptSource).toBe("Summary for bc-1.");
    expect(bc1.scriptFromDraft).toBe(false);
    expect(bc1.planSource).toBe("");
  });

  it("detects placeholder vs live URLs", () => {
    expect(isPlaceholderUrl("https://x/friday.mp4")).toBe(true);
    expect(isPlaceholderUrl("")).toBe(true);
    expect(isPlaceholderUrl("https://youtube.com/watch?v=abc")).toBe(false);
  });

  it("re-import refreshes sources but never clobbers work-in-progress", () => {
    const sources = toSources(RAW as never);
    const first = mergeSlots({}, sources, RAW as never, DRAFTS);
    const key = "intermediate-class/ic-1";
    const worked = {
      ...first[key],
      status: "recorded" as const,
      notes: "redo the intro",
      scriptOverride: "My custom opening.",
    };
    const updatedRaw = {
      courses: RAW.courses.map((c) =>
        c.id === "intermediate-class"
          ? { ...c, lessons: c.lessons.map((l) => (l.id === "ic-1" ? { ...l, title: "Retitled!" } : l)) }
          : c,
      ),
    };
    const second = mergeSlots(
      { ...first, [key]: worked },
      toSources(updatedRaw as never),
      updatedRaw as never,
      DRAFTS,
    );
    expect(second[key].status).toBe("recorded");
    expect(second[key].notes).toBe("redo the intro");
    expect(second[key].scriptOverride).toBe("My custom opening.");
    expect(second[key].lessonTitle).toBe("Retitled!"); // source data refreshed
    expect(second[key].scriptSource).toContain("Welcome to lesson one"); // fresh source retained
  });
});

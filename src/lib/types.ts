/* Core types for the Video Lesson Creator.
 * A "slot" is one lesson that needs a video (or a custom item the creator added).
 * Work-in-progress state persists locally; the instructor app's data is imported
 * read-only and snapshotted — the tool never writes back without an explicit export. */

export type SlotStatus = "not_started" | "recorded" | "drafted" | "accepted";

export interface LessonSource {
  id: string;
  courseId: string;
  courseTitle: string;
  courseEmoji: string;
  title: string;
  order: number; // 1-based position in its course
  videoUrl: string;
}

export interface PlanSections {
  outcome?: string; // 1. LEARNING OUTCOME
  outline?: string; // 2. TIMED LESSON OUTLINE
  narration?: string; // 3. NARRATION SCRIPT
  visualPlan?: string; // 4. VISUAL AND SHOT PLAN
  aiPrompts?: string; // 5. AI VIDEO CLIP PROMPTS
  practice?: string; // 6. LEARNER PRACTICE
  recap?: string; // 7. RECAP
  accuracy?: string; // 8. ACCURACY CHECK
}

export interface ParsedPlan {
  title: string;
  sections: PlanSections;
  others: { heading: string; body: string }[]; // anything unrecognized
}

/** Everything the tool knows about one work item. Persisted. */
export interface TakeMeta {
  id: string;
  label: string;
  createdAt: string;
  durationSec: number;
  sizeBytes: number;
  mime: string;
  exportedAt: string | null;
  trimmedFrom: string | null;
}

export interface Slot {
  key: string; // `${courseId}/${lessonId}` or `custom/${id}`
  custom: boolean;
  courseId: string;
  courseTitle: string;
  courseEmoji: string;
  lessonTitle: string;
  order: number;
  videoUrl: string;
  /** script shown in the teleprompter; editable copy lives in `scriptOverride` */
  scriptSource: string; // draft narration, or lesson summary, or ""
  scriptFromDraft: boolean;
  planSource: string; // §4 visual/shot plan, or ""
  outlineSource: string; // §2 timed outline, or ""
  aiPrompts: string; // §5 — future AI-generation hooks
  draftName: string | null; // md filename the plan came from
  // WIP state
  status: SlotStatus;
  notes: string;
  scriptOverride: string | null;
  planOverride: string | null;
  takes: TakeMeta[];
}

/** Snapshot of the instructor app's data, imported once and re-importable. */
export interface AppSnapshot {
  importedAt: string;
  courseCount: number;
  lessonCount: number;
  sourceLabel: string; // e.g. "dev snapshot from instructor repo" / "file import"
}

export const PLACEHOLDER_MARKER = "friday.mp4";

export function isPlaceholderUrl(url: string): boolean {
  return !url || url.includes(PLACEHOLDER_MARKER);
}

/* Derives the work list from an imported snapshot of the instructor app's data.
 * Draft markdown files join to lessons by course + order:
 *   intermediate-class lesson 3 (ic-3) -> intermediate-03-*.md
 * Courses without drafts (beginner, playbooks, fun classes) fall back to the
 * lesson `summary` as the starting script. */
import { parsePlan } from "./mdplan";
import {
  isPlaceholderUrl,
  type AppSnapshot,
  type LessonSource,
  type ParsedPlan,
  type PlanSections,
  type Slot,
  type SlotStatus,
} from "./types";

/** Courses that have teleprompter-ready drafts in lesson_drafts/. */
export const DRAFT_COURSE_PREFIX: Record<string, string> = {
  "intermediate-class": "intermediate",
  "advanced-class": "advanced",
  "pro-class": "pro",
  "beginner-class": "beginner",
  "shoot-the-moon": "moon",
  "following-the-rainbow": "rainbow",
  "northern-lights": "aurora",
  "free-exposure-triangle": "et",
  "intro-digital-photography": "idp",
  "free-motion-and-blur": "mb",
  "photography-masterclass": "pm",
  "portrait-course": "portrait",
  "street-course": "street",
  "fine-art-course": "fine-art",
  "night-celestial-course": "night",
  "commercial-photography": "commercial",
  "post-processing-course": "post",
  "wedding-event-playbook": "wedding",
  "wildlife-playbook": "wildlife",
  "food-playbook": "food",
  "pet-playbook": "pet",
  "sports-playbook": "sports",
  "macro-playbook": "macro",
  "fashion-playbook": "fashion",
  "travel-playbook": "travel",
  "underwater-playbook": "underwater",
  "conceptual-playbook": "conceptual",
  "nikon-school-course": "nikon",
  "online-workshops-course": "workshops",
};

export interface RawCourse {
  id: string;
  title: string;
  cover_emoji?: string;
  level?: string;
  lessons: { id: string; title: string; summary?: string; video_url?: string }[];
}

export interface RawSnapshot {
  courses: RawCourse[];
}

export function snapshotFromRaw(raw: RawSnapshot, sourceLabel: string): AppSnapshot {
  return {
    importedAt: new Date().toISOString(),
    courseCount: raw.courses.length,
    lessonCount: raw.courses.reduce((n, c) => n + c.lessons.length, 0),
    sourceLabel,
  };
}

export function toSources(raw: RawSnapshot): LessonSource[] {
  const out: LessonSource[] = [];
  for (const course of raw.courses) {
    course.lessons.forEach((lesson, i) => {
      out.push({
        id: lesson.id,
        courseId: course.id,
        courseTitle: course.title,
        courseEmoji: course.cover_emoji ?? "🎬",
        title: lesson.title,
        order: i + 1,
        videoUrl: lesson.video_url ?? "",
      });
    });
  }
  return out;
}

/** Find the draft md for a lesson: `intermediate-03-…` for ic-3, etc. */
export function draftFor(source: LessonSource, drafts: Record<string, string>): string | null {
  const prefix = DRAFT_COURSE_PREFIX[source.courseId];
  if (!prefix) return null;
  const stem = `${prefix}-${String(source.order).padStart(2, "0")}-`;
  const path = Object.keys(drafts).find((p) => {
    const file = p.split("/").pop() ?? p;
    return file.startsWith(stem);
  });
  return path ?? null;
}

export interface MaterializedSlot {
  key: string;
  custom: boolean;
  courseId: string;
  courseTitle: string;
  courseEmoji: string;
  lessonTitle: string;
  order: number;
  videoUrl: string;
  scriptSource: string;
  scriptFromDraft: boolean;
  planSource: string;
  outlineSource: string;
  aiPrompts: string;
  draftName: string | null;
}

export function materializeSlot(source: LessonSource, summary: string, drafts: Record<string, string>): MaterializedSlot {  const draftPath = draftFor(source, drafts);
  const plan: ParsedPlan | null = draftPath ? parsePlan(drafts[draftPath]) : null;
  const sections: PlanSections = plan?.sections ?? {};
  const file = draftPath ? (draftPath.split("/").pop() ?? draftPath) : null;
  const narration = sections.narration ?? "";
  return {
    key: `${source.courseId}/${source.id}`,
    custom: false,
    courseId: source.courseId,
    courseTitle: source.courseTitle,
    courseEmoji: source.courseEmoji,
    lessonTitle: source.title,
    order: source.order,
    videoUrl: source.videoUrl,
    // draft narration wins; otherwise the lesson summary is the starting point
    scriptSource: narration || summary || "",
    scriptFromDraft: !!narration,
    planSource: sections.visualPlan ?? "",
    outlineSource: sections.outline ?? "",
    aiPrompts: sections.aiPrompts ?? "",
    draftName: file,
  };
}

export interface SlotWip {
  status: SlotStatus;
  notes: string;
  scriptOverride: string | null;
  planOverride: string | null;
}

/** Re-importing app data refreshes sources but never clobbers work-in-progress. */
export function mergeSlots(
  existing: Record<string, Slot & SlotWip>,
  sources: LessonSource[],
  raw: RawSnapshot,
  drafts: Record<string, string>,
): Record<string, Slot & SlotWip> {
  const next: Record<string, Slot & SlotWip> = { ...existing };
  for (const source of sources) {
    const lesson = raw.courses
      .find((c) => c.id === source.courseId)
      ?.lessons.find((l) => l.id === source.id);
    const prior = existing[`${source.courseId}/${source.id}`];
    const fresh: Slot & SlotWip = {
      ...materializeSlot(source, lesson?.summary ?? "", drafts),
      status: "not_started",
      notes: "",
      scriptOverride: null,
      planOverride: null,
      takes: [],
    };
    next[fresh.key] = prior
      ? {
          ...fresh,
          status: prior.status,
          notes: prior.notes,
          scriptOverride: prior.scriptOverride,
          planOverride: prior.planOverride,
          takes: prior.takes ?? [],
        }
      : fresh;
  }
  return next;
}

export { isPlaceholderUrl };

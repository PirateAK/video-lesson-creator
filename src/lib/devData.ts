/* Optional dev seed from the sibling instructor repo (sandbox/workspace only).
 * Uses import.meta.glob so a MISSING sibling repo resolves to nothing instead
 * of breaking the dev server — on a standalone machine this simply yields null. */
import type { RawSnapshot } from "./slots";

const coursesModules = import.meta.glob("../../../../data/training_courses.json", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const draftModules = import.meta.glob("../../../../lesson_drafts/**/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export const SIBLING_COURSES: RawSnapshot["courses"] | null = (() => {
  const raw = Object.values(coursesModules)[0];
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as RawSnapshot).courses;
  } catch {
    return null;
  }
})();

export const SIBLING_DRAFTS = draftModules;
export const SIBLING_LABEL = "dev snapshot — instructor repo (sibling)";

/* Dev-only seed: pulls the sibling instructor repo's data directly so the tool
 * boots preloaded inside the workspace. In production/local use the same data
 * arrives through the Import panel (src/lib/importer.ts). */
import coursesJson from "../../../../data/training_courses.json";
import type { RawSnapshot } from "./slots";

const draftModules = import.meta.glob("../../../../lesson_drafts/**/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export const DEV_COURSES = (coursesJson as unknown as RawSnapshot).courses;
export const DEV_DRAFTS = draftModules;
export const DEV_LABEL = "dev snapshot — instructor repo (sibling)";

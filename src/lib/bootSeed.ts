/* Boot seed — fills an empty tool with the instructor app's data.
 * Order: sibling repo (sandbox dev) → bundled snapshot in /seed/ (works on any
 * machine) → null (board shows the Import panel). Never overwrites existing
 * work: the store guards the call, and importRaw merges without clobbering. */
import { SIBLING_COURSES, SIBLING_DRAFTS, SIBLING_LABEL } from "./devData";
import type { RawSnapshot } from "./slots";

export interface BootSeed {
  courses: RawSnapshot["courses"];
  drafts: Record<string, string>;
  label: string;
}

interface SeedManifest {
  drafts: string[];
}

export async function bootSeed(): Promise<BootSeed | null> {
  if (SIBLING_COURSES && Object.keys(SIBLING_DRAFTS).length > 0) {
    return { courses: SIBLING_COURSES, drafts: SIBLING_DRAFTS, label: SIBLING_LABEL };
  }

  try {
    const res = await fetch("seed/manifest.json");
    if (!res.ok) return null;
    const manifest = (await res.json()) as SeedManifest;
    const rawRes = await fetch("seed/training_courses.json");
    if (!rawRes.ok) return null;
    const raw = (JSON.parse(await rawRes.text()) as RawSnapshot);
    const drafts: Record<string, string> = {};
    for (const name of manifest.drafts) {
      const dr = await fetch(`seed/lesson_drafts/${name}`);
      if (dr.ok) drafts[name] = await dr.text();
    }
    return { courses: raw.courses, drafts, label: "bundled snapshot (re-import to refresh)" };
  } catch {
    return null;
  }
}

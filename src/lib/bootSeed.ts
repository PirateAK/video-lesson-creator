/* Boot seed — fills an empty tool with the instructor app's data, and refreshes
 * sources when a NEWER bundled seed ships (version-gated; work is preserved).
 * Order: sibling repo (sandbox dev) → bundled snapshot in /seed/ (any machine). */
import { SIBLING_COURSES, SIBLING_DRAFTS, SIBLING_LABEL } from "./devData";
import type { RawSnapshot } from "./slots";

export const SEED_VERSION = 2; // bump when public/seed content changes

export interface BootSeed {
  courses: RawSnapshot["courses"];
  drafts: Record<string, string>;
  label: string;
  seedVersion: number;
}

interface SeedManifest {
  drafts: string[];
  seedVersion?: number;
}

export async function bootSeed(): Promise<BootSeed | null> {
  if (SIBLING_COURSES && Object.keys(SIBLING_DRAFTS).length > 0) {
    return { courses: SIBLING_COURSES, drafts: SIBLING_DRAFTS, label: SIBLING_LABEL, seedVersion: SEED_VERSION };
  }

  try {
    const res = await fetch("seed/manifest.json");
    if (!res.ok) return null;
    const manifest = (await res.json()) as SeedManifest;
    const rawRes = await fetch("seed/training_courses.json");
    if (!rawRes.ok) return null;
    const raw = JSON.parse(await rawRes.text()) as RawSnapshot;
    const drafts: Record<string, string> = {};
    for (const name of manifest.drafts) {
      const dr = await fetch(`seed/lesson_drafts/${name}`);
      if (dr.ok) drafts[name] = await dr.text();
    }
    return {
      courses: raw.courses,
      drafts,
      label: `bundled snapshot v${manifest.seedVersion ?? 1} (re-import to refresh)`,
      seedVersion: manifest.seedVersion ?? 1,
    };
  } catch {
    return null;
  }
}

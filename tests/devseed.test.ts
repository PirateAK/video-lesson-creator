import { describe, expect, it } from "vitest";
import { mergeSlots, toSources } from "../src/lib/slots";
import { readFileSync } from "node:fs";

const SEED = "public/seed";

describe("bundled seed load path", () => {
  it("materializes every slot from public/seed without throwing", () => {
    const raw = JSON.parse(readFileSync(`${SEED}/training_courses.json`, "utf-8"));
    const manifest = JSON.parse(readFileSync(`${SEED}/manifest.json`, "utf-8")) as {
      drafts: string[];
      seedVersion: number;
    };

    const drafts: Record<string, string> = {};
    for (const name of manifest.drafts) {
      drafts[name] = readFileSync(`${SEED}/lesson_drafts/${name}`, "utf-8");
    }

    const sources = toSources(raw);
    expect(sources.length).toBe(152);

    const slots = mergeSlots({}, sources, raw, drafts);
    const all = Object.values(slots);
    expect(all.length).toBe(152);

    // every lesson in the curriculum now has a teleprompter-ready draft
    const withDraft = all.filter((s) => s.scriptFromDraft);
    expect(withDraft.length).toBe(152);
    expect(withDraft.every((s) => s.scriptSource.length > 100)).toBe(true);
    expect(manifest.seedVersion).toBeGreaterThanOrEqual(2);
  });
});

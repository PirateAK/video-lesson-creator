/* Integration test: the BUNDLED seed (public/seed) materializes the full work
 * list — this is what a standalone machine boots with. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mergeSlots, toSources } from "../src/lib/slots";

const SEED = "public/seed";

describe("bundled seed load path", () => {
  it("materializes every slot from public/seed without throwing", () => {
    const raw = JSON.parse(readFileSync(`${SEED}/training_courses.json`, "utf-8"));
    const manifest = JSON.parse(readFileSync(`${SEED}/manifest.json`, "utf-8")) as {
      drafts: string[];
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

    const withDraft = all.filter((s) => s.scriptFromDraft);
    expect(withDraft.length).toBe(37); // intermediate 13 + advanced 12 + pro 12
    expect(withDraft.every((s) => s.scriptSource.length > 100)).toBe(true);
    expect(withDraft.every((s) => s.planSource.length > 0)).toBe(true);
    expect(all.every((s) => s.scriptSource.length > 0)).toBe(true);
  });
});

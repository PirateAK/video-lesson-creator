import { describe, expect, it } from "vitest";
import { parsePlan } from "../src/lib/mdplan";

const DRAFT = `# Intermediate Lesson 1 — Manual Exposure in Practice

## 1. LEARNING OUTCOME
Shoot in M with confidence.

## 2. TIMED LESSON OUTLINE
0:00 hook — a blown sky.
3:00 the triangle in practice.

## 3. NARRATION SCRIPT
Welcome back. Today we put M mode to work...

## 4. VISUAL AND SHOT PLAN
- Talking head for the hook
- Screen recording of the simulator

## 5. AI VIDEO CLIP PROMPTS
Clip 1: close-up of a dial turning.

## 6. LEARNER PRACTICE
Practice: three frames at -1, 0, +1 EV.

## 7. RECAP
M mode = your decision, verified by the meter.

## 8. ACCURACY CHECK
Meter reads zero, histogram has data at both ends.
`;

describe("parsePlan", () => {
  it("splits the 8 sections by heading", () => {
    const plan = parsePlan(DRAFT);
    expect(plan.title).toBe("Intermediate Lesson 1 — Manual Exposure in Practice");
    expect(plan.sections.outcome).toContain("M with confidence");
    expect(plan.sections.outline).toContain("0:00 hook");
    expect(plan.sections.narration).toContain("Welcome back");
    expect(plan.sections.visualPlan).toContain("Screen recording");
    expect(plan.sections.aiPrompts).toContain("Clip 1");
    expect(plan.sections.practice).toContain("three frames");
    expect(plan.sections.recap).toContain("your decision");
    expect(plan.sections.accuracy).toContain("histogram");
    expect(plan.others).toHaveLength(0);
  });

  it("keeps section bodies inside their own headings (no bleed)", () => {
    const plan = parsePlan(DRAFT);
    expect(plan.sections.narration).not.toContain("Screen recording");
    expect(plan.sections.outcome).not.toContain("0:00 hook");
  });

  it("collects unrecognized sections into others instead of dropping them", () => {
    const plan = parsePlan(DRAFT + "\n## 9. APPENDIX\nGear list.\n");
    expect(plan.others).toHaveLength(1);
    expect(plan.others[0].heading).toContain("APPENDIX");
    expect(plan.others[0].body).toContain("Gear list");
  });

  it("handles CRLF line endings", () => {
    const plan = parsePlan(DRAFT.replace(/\n/g, "\r\n"));
    expect(plan.sections.narration).toContain("Welcome back");
  });
});

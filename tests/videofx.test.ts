import { describe, expect, it } from "vitest";
import { applyKey, fitSize, hexToRgb, isKeyViable, lightingFilter, rgbToHex } from "../src/lib/videofx";

describe("videofx", () => {
  it("parses and serializes colors", () => {
    expect(hexToRgb("#00b140")).toEqual([0, 177, 64]);
    expect(rgbToHex([0, 177, 64])).toBe("#00b140");
    expect(hexToRgb("nonsense")).toEqual([0, 180, 80]); // safe default
  });

  it("replaces keyed pixels and keeps the subject", () => {
    const data = new Uint8ClampedArray([0, 177, 64, 255, 10, 170, 60, 255, 200, 150, 120, 255]);
    applyKey(data, {
      backdropOn: true,
      keyRgb: [0, 177, 64],
      tolerance: 40,
      backdropRgb: [11, 102, 35],
    });
    expect([data[0], data[1], data[2]]).toEqual([11, 102, 35]); // exact -> backdrop
    expect([data[4], data[5], data[6]]).toEqual([11, 102, 35]); // near -> backdrop
    expect([data[8], data[9], data[10]]).toEqual([200, 150, 120]); // subject kept
  });

  it("keys by CHROMA: a bright or dark version of the backdrop both key, skin never does", () => {
    // bright green screen and its dark shadowed fold share chroma — both key
    const data = new Uint8ClampedArray([
      0, 177, 64, 255, // bright key
      0, 90, 35, 255, // same green family, much darker
    ]);
    applyKey(data, { backdropOn: true, keyRgb: [0, 177, 64], tolerance: 80, backdropRgb: [11, 102, 35] });
    expect([data[0], data[1], data[2]]).toEqual([11, 102, 35]);
    expect([data[4], data[5], data[6]]).toEqual([11, 102, 35]);

    // skin with SIMILAR luminance to the key must survive (the old RGB-distance bug)
    const skin = new Uint8ClampedArray([224, 172, 150, 255]); // light warm tone, luma ≈ key
    applyKey(skin, { backdropOn: true, keyRgb: [0, 177, 64], tolerance: 90, backdropRgb: [11, 102, 35] });
    expect(skin[0]).toBe(224);
    expect(skin[1]).toBe(172);
    expect(skin[2]).toBe(150);
  });

  it("flags gray/white key colors as unkeyable", () => {
    expect(isKeyViable([230, 228, 220])).toBe(false); // light wall
    expect(isKeyViable([128, 128, 128])).toBe(false); // gray
    expect(isKeyViable([0, 177, 64])).toBe(true); // chroma green
    expect(isKeyViable([30, 60, 200])).toBe(true); // blue
  });

  it("blends the soft edge instead of hard-cutting it", () => {
    const data = new Uint8ClampedArray([20, 192, 58, 255]); // chroma just past the hard cut
    applyKey(data, { backdropOn: true, keyRgb: [0, 177, 64], tolerance: 10, backdropRgb: [255, 0, 0] });
    const [r, g] = [data[0], data[1]];
    expect(r).toBeGreaterThan(0);
    expect(r).toBeLessThan(255);
    expect(g).toBeGreaterThan(0);
    expect(g).toBeLessThan(190);
  });

  it("returns a CSS filter only for non-neutral lighting", () => {
    expect(lightingFilter(100, 100)).toBe("");
    expect(lightingFilter(120, 100)).toBe("brightness(1.20)");
    expect(lightingFilter(100, 110)).toBe("contrast(1.10)");
    expect(lightingFilter(80, 115)).toBe("brightness(0.80) contrast(1.15)");
  });

  it("caps processing resolution", () => {
    expect(fitSize(1920, 1080)).toEqual({ w: 960, h: 540 });
    expect(fitSize(640, 480)).toEqual({ w: 640, h: 480 });
    expect(fitSize(0, 0)).toEqual({ w: 640, h: 360 });
  });
});

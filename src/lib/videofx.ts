/* Camera processing for the recorder — lighting via canvas filters and an
 * old-school chroma-key "digital backdrop" (sample a key color from the
 * preview — usually a green/blue screen — and replace it per-pixel).
 * Pure functions here; the Recorder drives them per animation frame. */

export interface FxSettings {
  backdropOn: boolean;
  keyRgb: [number, number, number];
  /** color-match radius (0-255 scale) */
  tolerance: number;
  backdropRgb: [number, number, number];
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 180, 80];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb: [number, number, number]): string {
  return "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}

/** Replace keyed pixels with the backdrop color. Soft edge blends between
 * tolerance and tolerance*1.6 so hair/edges don't get a hard fringe.
 * Mutates `data` (RGBA, row-major) in place. */
export function applyKey(data: Uint8ClampedArray, s: FxSettings): void {
  const [kr, kg, kb] = s.keyRgb;
  const [br, bg, bb] = s.backdropRgb;
  const tol = Math.max(4, s.tolerance);
  const soft = tol * 1.6;
  const tol2 = tol * tol;
  const soft2 = soft * soft;

  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - kr;
    const dg = data[i + 1] - kg;
    const db = data[i + 2] - kb;
    const d2 = dr * dr + dg * dg + db * db;
    if (d2 <= tol2) {
      data[i] = br;
      data[i + 1] = bg;
      data[i + 2] = bb;
    } else if (d2 < soft2) {
      const t = (Math.sqrt(d2) - tol) / (soft - tol); // 0..1 toward "keep"
      data[i] = data[i] * t + br * (1 - t);
      data[i + 1] = data[i + 1] * t + bg * (1 - t);
      data[i + 2] = data[i + 2] * t + bb * (1 - t);
    }
  }
}

/** CSS filter string for the lighting pass (drawImage-time, GPU accelerated). */
export function lightingFilter(brightnessPct: number, contrastPct: number): string {
  const parts: string[] = [];
  if (brightnessPct !== 100) parts.push(`brightness(${(brightnessPct / 100).toFixed(2)})`);
  if (contrastPct !== 100) parts.push(`contrast(${(contrastPct / 100).toFixed(2)})`);
  return parts.join(" ");
}

/** Recording resolution cap — keying is per-pixel JS; 960 wide keeps it cheap. */
export function fitSize(vw: number, vh: number, maxW = 960): { w: number; h: number } {
  if (!vw || !vh) return { w: 640, h: 360 };
  if (vw <= maxW) return { w: vw, h: vh };
  return { w: maxW, h: Math.round((vh * maxW) / vw) };
}

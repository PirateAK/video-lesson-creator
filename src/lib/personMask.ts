/* Person segmentation — on-device MediaPipe ImageSegmenter (selfie model).
 * The model (249 KB) and WASM runtime ship inside the tool, so person
 * cut-out works offline on crew machines. No green sheet required.
 * Runs on GPU when available, CPU fallback otherwise. */
import { FilesetResolver, ImageSegmenter, type MPMask } from "@mediapipe/tasks-vision";

let segmenterPromise: Promise<ImageSegmenter> | null = null;

/** Drop the cached segmenter so the next getSegmenter() rebuilds it
 * (used to force a CPU retry after repeated GPU failures). */
export function resetSegmenter(): void {
  segmenterPromise = null;
}

export async function getSegmenter(forceCpu = false): Promise<ImageSegmenter> {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      const make = (delegate: "GPU" | "CPU") =>
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: "/models/selfie_segmenter.tflite", delegate },
          runningMode: "VIDEO",
          outputCategoryMask: true,
          outputConfidenceMasks: false,
        });
      if (forceCpu) return make("CPU");
      try {
        return await make("GPU");
      } catch {
        return await make("CPU"); // some browsers/devices lack usable GPU delegates
      }
    })().catch((err) => {
      segmenterPromise = null; // allow retry on next selection
      throw err;
    });
  }
  return segmenterPromise;
}

/** Paint the category mask into an alpha canvas: person = opaque, background =
 * transparent. The selfie model's category mask reads 0 = PERSON (foreground),
 * 1+ = background — the opposite of what the docs suggest, verified on camera.
 * When `prevData` is supplied (last frame's mask), edge alpha is blended across
 * frames — that steadies the wandering cutout edges. Returns this frame's raw
 * mask data (pass it back as prevData next frame). */
export function maskToAlphaCanvas(
  mask: MPMask,
  canvas: HTMLCanvasElement,
  prevData?: Uint8Array | null,
): Uint8Array {
  const w = mask.width;
  const h = mask.height;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Uint8Array(0);
  const data = mask.getAsUint8Array();
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < data.length; i++) {
    const o = i * 4;
    const cur = data[i] === 0 ? 0.55 : 0;
    const prev = prevData && prevData[i] === 0 ? 0.45 : 0;
    img.data[o] = 255;
    img.data[o + 1] = 255;
    img.data[o + 2] = 255;
    img.data[o + 3] = Math.round((cur + prev) * 255);
  }
  ctx.putImageData(img, 0, 0);
  return data.slice();
}

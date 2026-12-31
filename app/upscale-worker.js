// Makes a small picture larger, piece by piece, away from the page. Real-ESRGAN general x4 v3 (BSD-3-Clause), nothing leaves the device.
"use strict";
let s = null;
self.onmessage = async (e) => {
  try {
    const { base, w, h, rgba } = e.data;
    if (!s) { importScripts(base + "ort.wasm.min.js"); ort.env.wasm.wasmPaths = base; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1; ort.env.logLevel = "error"; s = await ort.InferenceSession.create(new Uint8Array(await (await fetch(base + "sr.onnx")).arrayBuffer()), { executionProviders: ["wasm"] }); }
    const T = 112, P = 8, nx = Math.ceil(w / T), ny = Math.ceil(h / T); let n = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = i * T, y0 = j * T, tw = Math.min(T, w - x0), th = Math.min(T, h - y0), W = tw + 2 * P, H = th + 2 * P, a = new Float32Array(3 * W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = Math.min(w - 1, Math.max(0, x0 + x - P)), sy = Math.min(h - 1, Math.max(0, y0 + y - P)), q = (sy * w + sx) * 4, k = y * W + x; a[k] = rgba[q] / 255; a[W * H + k] = rgba[q + 1] / 255; a[2 * W * H + k] = rgba[q + 2] / 255; }
      const r = (await s.run({ x: new ort.Tensor("float32", a, [1, 3, H, W]) })).y, d = r.data, OW = W * 4, O = OW * H * 4, ow = tw * 4, oh = th * 4, out = new Uint8ClampedArray(ow * oh * 4);
      for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const k = (y + P * 4) * OW + x + P * 4, q = (y * ow + x) * 4; out[q] = d[k] * 255; out[q + 1] = d[O + k] * 255; out[q + 2] = d[2 * O + k] * 255; out[q + 3] = 255; }
      r.dispose?.(); postMessage({ x: x0 * 4, y: y0 * 4, w: ow, h: oh, out, done: ++n / (nx * ny) }, [out.buffer]);
    }
    postMessage({ end: true });
  } catch (x) { postMessage({ error: String(x?.message || x) }); }
};

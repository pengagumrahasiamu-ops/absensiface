import { cp, mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const kioskRoot = path.resolve(__dirname, "..");
const modelsDir = path.join(kioskRoot, "public", "models");
const wasmTargetDir = path.join(modelsDir, "wasm");
const wasmSourceDir = path.join(
  kioskRoot,
  "node_modules",
  "@mediapipe",
  "tasks-vision",
  "wasm"
);

const BLAZEFACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
const BLAZEFACE_MODEL_PATH = path.join(
  modelsDir,
  "blaze_face_short_range.tflite"
);

async function fileHasContent(filePath) {
  try {
    const info = await stat(filePath);
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
}

async function copyLocalWasm() {
  await mkdir(wasmTargetDir, { recursive: true });
  await cp(wasmSourceDir, wasmTargetDir, { recursive: true, force: true });
  console.log(`[OK] Runtime WASM MediaPipe disalin ke ${wasmTargetDir}`);
}

async function downloadBlazeFaceModel() {
  await mkdir(modelsDir, { recursive: true });
  if (await fileHasContent(BLAZEFACE_MODEL_PATH)) {
    console.log(`[SKIP] Model lokal sudah tersedia di ${BLAZEFACE_MODEL_PATH}`);
    return;
  }

  console.log(`Mengunduh ${BLAZEFACE_MODEL_URL} ...`);
  const response = await fetch(BLAZEFACE_MODEL_URL);
  if (!response.ok) {
    throw new Error(
      `Gagal mengunduh model BlazeFace (HTTP ${response.status} ${response.statusText})`
    );
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  await writeFile(BLAZEFACE_MODEL_PATH, buffer);
  const sizeKb = (buffer.byteLength / 1024).toFixed(1);
  console.log(`[OK] Model tersimpan di ${BLAZEFACE_MODEL_PATH} (${sizeKb} KB)`);
}

async function main() {
  await copyLocalWasm();
  await downloadBlazeFaceModel();
  console.log("Seluruh aset deteksi wajah lokal kiosk siap digunakan offline.");
}

main().catch((err) => {
  console.error("[ERROR]", err);
  process.exit(1);
});

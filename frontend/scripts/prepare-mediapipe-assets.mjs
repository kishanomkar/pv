import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const wasmSource = path.join(
  frontendDirectory,
  "node_modules",
  "@mediapipe",
  "tasks-vision",
  "wasm"
);
const publicDirectory = path.join(frontendDirectory, "public");
const wasmDirectory = path.join(publicDirectory, "mediapipe", "wasm");

await mkdir(wasmDirectory, { recursive: true });

await Promise.all([
  copyFile(
    path.join(wasmSource, "vision_wasm_internal.js"),
    path.join(wasmDirectory, "vision_wasm_internal.js")
  ),
  copyFile(
    path.join(wasmSource, "vision_wasm_internal.wasm"),
    path.join(wasmDirectory, "vision_wasm_internal.wasm")
  ),
  copyFile(
    path.join(wasmSource, "vision_wasm_module_internal.js"),
    path.join(wasmDirectory, "vision_wasm_module_internal.js")
  ),
  copyFile(
    path.join(wasmSource, "vision_wasm_module_internal.wasm"),
    path.join(wasmDirectory, "vision_wasm_module_internal.wasm")
  ),
]);

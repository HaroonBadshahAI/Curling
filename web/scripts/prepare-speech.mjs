import { copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
await copyFile(require.resolve("@remotion/whisper-web/main"), "public/speech/main.js");

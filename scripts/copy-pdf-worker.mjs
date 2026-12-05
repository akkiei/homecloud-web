// Copies pdf.js's worker into public/ so it is served from this site (the CSP
// allows workers only from 'self'). Resolved through react-pdf so the worker
// always matches the pdf.js version react-pdf uses. Runs before dev and build.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const reactPdf = require.resolve("react-pdf", { paths: [root] });
const worker = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs", { paths: [dirname(reactPdf)] });

mkdirSync(join(root, "public"), { recursive: true });
copyFileSync(worker, join(root, "public", "pdf.worker.min.mjs"));

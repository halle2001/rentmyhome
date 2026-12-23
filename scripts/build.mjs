// Cloudflare Pages build: copies the static app into dist/ (the functions/ folder is built by Cloudflare itself).
import { cp, rm, mkdir } from "node:fs/promises";
const FILES = ["index.html", "styles.css", "config.js", "sw.js", "manifest.webmanifest", "_headers", "src", "vendor", "icons"];
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
for (const f of FILES) await cp(f, `dist/${f}`, { recursive: true });
console.log("dist/ ready:", FILES.join(", "));

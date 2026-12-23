// Rebuilds vendor/neon.js, the browser client (window.neon.createClient), from @neon/neon-js.
// Run after changing its version in package.json:  npm install && npm run vendor
import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
const pkg = JSON.parse(await readFile(new URL("../node_modules/@neon/neon-js/package.json", import.meta.url), "utf8"));
await build({
  stdin: { contents: 'export { createClient } from "@neon/neon-js/supabase";', resolveDir: process.cwd() },
  bundle: true, minify: true, format: "iife", globalName: "neon", target: "es2020", outfile: "vendor/neon.js"
});
const js = await readFile("vendor/neon.js", "utf8");
await writeFile("vendor/neon.js", `/*! @neon/neon-js ${pkg.version} (supabase-compatible client) bundled with esbuild: npm run vendor. Apache-2.0, see vendor/neon-LICENSE */\n` + js);
console.log("vendor/neon.js", pkg.version);

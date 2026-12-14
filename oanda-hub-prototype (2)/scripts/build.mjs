// Zero-dependency static build: copies what the site needs into dist/ (for GitHub Pages or any static host).
import { cpSync, rmSync, mkdirSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
for (const p of ["index.html", "src", "vendor", "assets", ".nojekyll"]) cpSync(p, `dist/${p}`, { recursive: true });
console.log("Built dist/");

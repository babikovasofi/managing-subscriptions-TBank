import fs from "node:fs";
import path from "node:path";
const [src, out] = process.argv.slice(2);
const names = ["credit-card","chart-column","bell","plus","film","music","cloud","graduation-cap","gamepad-2","utensils","briefcase","book-open","circle-ellipsis","moon","sun","star","chevron-left","chevron-right","pencil","arrow-up","arrow-right","clock","calendar","x","sparkles","repeat","check","eye-off","ban"];
const all = [];
for (const n of names) for (const v of [""]) {
  const f = path.join(src, n + v + ".svg");
  if (!fs.existsSync(f)) continue;
  const svg = fs.readFileSync(f, "utf8");
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>[\s\S]*$/, "")
    .replace(/\s*vector-effect="non-scaling-stroke"/g, "").replace(/\s+/g, " ").trim();
  if (/<script|on\w+=|href=/i.test(inner)) throw new Error("unexpected content in " + f);
  
  all.push([n + v, inner]);
}
let ts = `// AUTO-GENERATED из @taiga-ui/icons (открытый набор иконок Taiga UI / Т-Банк, на основе Lucide).
// Лицензия: ISC (Lucide) / Apache-2.0 (Taiga UI). Copyright (c) Lucide Contributors 2022, Cole Bemis 2013-2022 (Feather, MIT).
// Регенерация: node scripts/gen-icons.mjs <path-to>/@taiga-ui/icons/src components/ui/icons.generated.ts
export const ICONS = {\n`;
for (const [n, inner] of all) ts += `  ${JSON.stringify(n)}: { body: ${JSON.stringify(inner)} },\n`;
ts += `} as const;\n\nexport type IconName = keyof typeof ICONS;\n`;
fs.writeFileSync(out, ts);
console.log(all.length + " icons");

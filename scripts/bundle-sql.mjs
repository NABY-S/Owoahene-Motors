// Joins the migrations into supabase/setup.sql for pasting into the Supabase SQL Editor.
import { readdir, readFile, writeFile } from "node:fs/promises";

const dir = "supabase/migrations";
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
const parts = await Promise.all(
  files.map(async (f) => `-- ===== ${f} =====\n${await readFile(`${dir}/${f}`, "utf8")}`),
);
await writeFile(
  "supabase/setup.sql",
  `-- Owoahene Motors: complete database setup, for a NEW and EMPTY Supabase test project.
-- Paste the whole file into the Supabase SQL Editor and press Run, once.
-- It runs as one step: if anything fails, nothing is changed.
-- Generated from supabase/migrations by "npm run db:bundle". Do not edit by hand.
begin;

${parts.join("\n")}
commit;
`,
);
console.log(`Wrote supabase/setup.sql from ${files.length} migrations`);

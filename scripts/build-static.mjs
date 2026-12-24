import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";

let { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: publishableKey } = process.env;
if (!url && !publishableKey) {
  let contents;
  try {
    contents = await readFile(".env.local", "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(
        "Provide the public Supabase configuration in the environment or .env.local.",
      );
    }
    throw error;
  }
  const local = parseEnv(contents);
  url = local.NEXT_PUBLIC_SUPABASE_URL;
  publishableKey = local.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}
if (
  url !== "https://petoxcsiibkjoibchmsy.supabase.co" ||
  !publishableKey?.startsWith("sb_publishable_")
) {
  throw new Error("The confirmed Supabase URL and publishable key are required.");
}

await mkdir("dist-static/assets", { recursive: true });
await Promise.all([
  copyFile("static-site/index.html", "dist-static/index.html"),
  copyFile("static-site/app.js", "dist-static/app.js"),
  copyFile("static-site/admin.html", "dist-static/admin.html"),
  copyFile("static-site/admin.js", "dist-static/admin.js"),
  copyFile("static-site/inventory.js", "dist-static/inventory.js"),
  copyFile("static-site/catalogue.js", "dist-static/catalogue.js"),
  copyFile("static-site/auth.js", "dist-static/auth.js"),
  copyFile("static-site/welcome.html", "dist-static/welcome.html"),
  copyFile("static-site/welcome.js", "dist-static/welcome.js"),
  copyFile("css/style.css", "dist-static/assets/style.css"),
  copyFile("images/logo.png", "dist-static/assets/logo.png"),
  copyFile("images/icon.png", "dist-static/assets/icon.png"),
  copyFile(
    "node_modules/@supabase/supabase-js/dist/umd/supabase.js",
    "dist-static/assets/supabase.js",
  ),
  copyFile("node_modules/@supabase/supabase-js/LICENSE", "dist-static/assets/supabase-LICENSE"),
  writeFile(
    "dist-static/assets/config.js",
    `window.OWOAHENE_CONFIG = ${JSON.stringify({ url, publishableKey })};\n`,
  ),
]);
console.log("Built the incomplete static application in dist-static. Do not publish it.");

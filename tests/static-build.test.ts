import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const script = resolve("scripts/build-static.mjs");
const projectUrl = "https://petoxcsiibkjoibchmsy.supabase.co";
let directory = "";

function fixture() {
  directory = mkdtempSync(join(tmpdir(), "owoahene-static-test-"));
  const paths = [
    ...[
      "index.html",
      "app.js",
      "admin.html",
      "admin.js",
      "inventory.js",
      "catalogue.js",
      "auth.js",
      "welcome.html",
      "welcome.js",
    ].map((file) => `static-site/${file}`),
    "css/style.css",
    "images/logo.png",
    "images/icon.png",
    "node_modules/@supabase/supabase-js/dist/umd/supabase.js",
    "node_modules/@supabase/supabase-js/LICENSE",
  ];
  for (const file of paths) {
    const path = join(directory, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "fixture");
  }
}

function build(environment: NodeJS.ProcessEnv) {
  return execFileSync(process.execPath, [script], {
    cwd: directory,
    env: environment,
    stdio: "pipe",
  });
}

afterEach(() => {
  if (directory) rmSync(directory, { recursive: true });
  directory = "";
});

describe("static build configuration", () => {
  it("uses public environment variables without copying the service-role value", () => {
    fixture();
    const key = "sb_publishable_environment_test";
    build({
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: projectUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
      SUPABASE_SERVICE_ROLE_KEY: "sensitive-test-value",
    });
    const config = readFileSync(join(directory, "dist-static/assets/config.js"), "utf8");
    expect(config).toBe(
      `window.OWOAHENE_CONFIG = ${JSON.stringify({ url: projectUrl, publishableKey: key })};\n`,
    );
    expect(config).not.toContain("sensitive-test-value");
    expect(readFileSync(join(directory, "dist-static/admin.html"), "utf8")).toBe("fixture");
  });

  it("reads local configuration when no public environment variables are set", () => {
    fixture();
    writeFileSync(
      join(directory, ".env.local"),
      `NEXT_PUBLIC_SUPABASE_URL=${projectUrl}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_local_test\n`,
    );
    const environment = { ...process.env };
    delete environment.NEXT_PUBLIC_SUPABASE_URL;
    delete environment.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    build(environment);
    expect(readFileSync(join(directory, "dist-static/assets/config.js"), "utf8")).toContain(
      "sb_publishable_local_test",
    );
  });

  it("rejects incomplete or secret-key browser configuration", () => {
    fixture();
    expect(() =>
      build({
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: projectUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "not-a-publishable-key",
      }),
    ).toThrow();
    expect(() =>
      build({
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: projectUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      }),
    ).toThrow();
  });
});

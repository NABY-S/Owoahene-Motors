// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const html = readFileSync("static-site/admin.html", "utf8");
const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1];
if (!body) throw new Error("The static admin page has no body.");

describe("static staff dashboard lifecycle", () => {
  let session: boolean;
  let signOutFails: boolean;
  let signOut: ReturnType<typeof vi.fn>;
  let getUser: ReturnType<typeof vi.fn>;
  let documentListeners: ReturnType<typeof vi.spyOn>;
  let windowListeners: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
    document.body.innerHTML = body;
    documentListeners = vi.spyOn(document, "addEventListener");
    windowListeners = vi.spyOn(window, "addEventListener");
    session = true;
    signOutFails = false;
    getUser = vi.fn(async () => ({ data: { user: { id: "staff-id" } }, error: null }));
    signOut = vi.fn(async () => {
      if (signOutFails) return { error: new Error("offline") };
      session = false;
      return { error: null };
    });
    const client = {
      auth: {
        getSession: vi.fn(async () => ({ data: { session: session ? {} : null }, error: null })),
        getUser,
        signOut,
        signInWithPassword: vi.fn(async () => {
          session = true;
          return { error: null };
        }),
      },
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                full_name: "Staff member",
                is_active: true,
                roles: {
                  code: "manager",
                  role_permissions: [{ permissions: { code: "reports.view" } }],
                },
              },
              error: null,
            }),
          }),
        }),
      })),
      rpc: vi.fn(async () => ({ data: [], error: null })),
    };
    Object.assign(window, {
      OWOAHENE_CONFIG: { url: "https://example.test", publishableKey: "test-key" },
      supabase: { createClient: () => client },
    });
    await import("../static-site/admin.js");
    await vi.advanceTimersByTimeAsync(0);
  });

  afterEach(() => {
    for (const [type, listener, options] of documentListeners.mock.calls) {
      document.removeEventListener(type, listener, options);
    }
    for (const [type, listener, options] of windowListeners.mock.calls) {
      window.removeEventListener(type, listener, options);
    }
    Reflect.deleteProperty(document, "visibilityState");
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders, rechecks, clears on hide, signs out and signs in again", async () => {
    const dashboard = document.querySelector<HTMLElement>("#dashboard")!;
    const login = document.querySelector<HTMLElement>("#login")!;
    const content = document.querySelector<HTMLElement>("#admin-content")!;
    expect(dashboard.hidden).toBe(false);
    expect(content.textContent).toContain("Welcome, Staff member");

    await vi.advanceTimersByTimeAsync(60_000);
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(content.textContent).toContain("Welcome, Staff member");

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(dashboard.hidden).toBe(true);
    expect(content.textContent).toBe("");

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(dashboard.hidden).toBe(false);
    expect(content.textContent).toContain("Welcome, Staff member");

    document.querySelector<HTMLButtonElement>("#sign-out")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(dashboard.hidden).toBe(true);
    expect(login.hidden).toBe(false);
    expect(content.textContent).toBe("");

    document.querySelector<HTMLInputElement>('[name="email"]')!.value = "staff@example.test";
    document.querySelector<HTMLInputElement>('[name="password"]')!.value = "test-password";
    document
      .querySelector<HTMLFormElement>("#login-form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(dashboard.hidden).toBe(false);
    expect(content.textContent).toContain("Welcome, Staff member");
    expect(document.querySelector<HTMLInputElement>('[name="password"]')!.value).toBe("");
  });

  it("keeps staff data cleared when sign-out fails and retries", async () => {
    signOutFails = true;
    document.querySelector<HTMLButtonElement>("#sign-out")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector<HTMLElement>("#dashboard")!.hidden).toBe(true);
    expect(document.querySelector("#admin-content")!.textContent).toBe("");
    expect(document.querySelector("#message")!.textContent).toContain("Sign-out failed");

    signOutFails = false;
    document.querySelector<HTMLButtonElement>("#retry")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(signOut).toHaveBeenCalledTimes(2);
    expect(document.querySelector<HTMLElement>("#login")!.hidden).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { getStaff, StaffAccessError } from "../static-site/auth.js";

function clientWith(profile: unknown, options: { session?: boolean; error?: Error } = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: profile, error: options.error ?? null });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: options.session === false ? null : { access_token: "test-token" } },
        error: null,
      }),
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "staff-id" } }, error: null }),
    },
    from: vi.fn().mockReturnValue({ select }),
    eq,
  };
}

const activeProfile = {
  full_name: "Staff member",
  is_active: true,
  roles: {
    code: "super_admin",
    role_permissions: [{ permissions: { code: "inventory.manage" } }],
  },
};

describe("static staff access", () => {
  it("uses the verified user ID and the profile's actual role and permissions", async () => {
    const client = clientWith(activeProfile);
    await expect(getStaff(client)).resolves.toMatchObject({
      id: "staff-id",
      role: "super_admin",
      permissions: ["inventory.manage"],
    });
    expect(client.auth.getUser).toHaveBeenCalledOnce();
    expect(client.eq).toHaveBeenCalledWith("id", "staff-id");
  });

  it("does not grant access without a session", async () => {
    const client = clientWith(activeProfile, { session: false });
    await expect(getStaff(client)).resolves.toBeNull();
    expect(client.auth.getUser).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalled();
  });

  it("does not trust a stored session when Supabase cannot verify the user", async () => {
    const client = clientWith(activeProfile);
    client.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: new Error("session rejected"),
    });
    await expect(getStaff(client)).rejects.toThrow("session rejected");
    expect(client.from).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { ...activeProfile, is_active: false },
    { ...activeProfile, roles: { ...activeProfile.roles, code: "unknown" } },
  ])("rejects a missing, inactive or unrecognised staff profile", async (profile) => {
    await expect(getStaff(clientWith(profile))).rejects.toBeInstanceOf(StaffAccessError);
  });

  it("does not treat a failed profile query as an authorised user", async () => {
    await expect(
      getStaff(clientWith(null, { error: new Error("database unavailable") })),
    ).rejects.toThrow("database unavailable");
  });

  it("fails closed when the permissions relationship is missing", async () => {
    const profile = { ...activeProfile, roles: { code: "manager", role_permissions: null } };
    await expect(getStaff(clientWith(profile))).rejects.toThrow("permissions");
  });
});

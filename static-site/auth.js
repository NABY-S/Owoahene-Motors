const ROLE_NAMES = {
  super_admin: "Super Administrator",
  manager: "Dealership Manager",
  inventory_manager: "Inventory Manager",
  sales_rep: "Sales Representative",
  content_manager: "Content Manager",
};

export class StaffAccessError extends Error {
  constructor() {
    super("This account does not have an active staff profile and recognised role.");
    this.name = "StaffAccessError";
  }
}

export async function getStaff(client) {
  const session = await client.auth.getSession();
  if (session.error) throw session.error;
  if (!session.data.session) return null;

  const auth = await client.auth.getUser();
  if (auth.error) throw auth.error;
  if (!auth.data.user) return null;

  const profile = await client
    .from("profiles")
    .select("full_name,is_active,roles(code,role_permissions(permissions(code)))")
    .eq("id", auth.data.user.id)
    .maybeSingle();
  if (profile.error) throw profile.error;
  const row = profile.data;
  const role = row?.roles;
  if (row?.is_active !== true || !role || !Object.hasOwn(ROLE_NAMES, role.code)) {
    throw new StaffAccessError();
  }
  if (!Array.isArray(role.role_permissions)) {
    throw new Error("Staff permissions could not be loaded.");
  }
  const permissions = role.role_permissions.map((item) => {
    const code = item.permissions?.code;
    if (typeof code !== "string") throw new Error("Staff permissions could not be loaded.");
    return code;
  });
  return {
    id: auth.data.user.id,
    fullName: row.full_name,
    role: role.code,
    roleName: ROLE_NAMES[role.code],
    permissions,
  };
}

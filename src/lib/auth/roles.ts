export const ROLES = [
  "super_admin",
  "manager",
  "inventory_manager",
  "sales_rep",
  "content_manager",
] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export const ROLE_NAMES: Record<Role, string> = {
  super_admin: "Super Administrator",
  manager: "Dealership Manager",
  inventory_manager: "Inventory Manager",
  sales_rep: "Sales Representative",
  content_manager: "Content Manager",
};

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const roles = new Set([
  "super_admin",
  "manager",
  "inventory_manager",
  "sales_rep",
  "content_manager",
]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const maxBodyBytes = 8192;

type ActorProfile = {
  is_active: boolean;
  roles: {
    role_permissions: { permissions: { code: string } | null }[];
  } | null;
};

function staticWelcomeLink(type: "invite" | "recovery", token: string) {
  const siteRoot = Deno.env.get("STAFF_ADMIN_SITE_URL");
  if (!siteRoot) throw new Error("Staff administration site URL is not configured.");
  const base = new URL(siteRoot);
  if (
    base.protocol !== "https:" &&
    base.hostname !== "localhost" &&
    base.hostname !== "127.0.0.1"
  ) {
    throw new Error("Staff administration site URL must use HTTPS.");
  }
  if (base.search || base.hash)
    throw new Error("Staff administration site URL must not include a query or fragment.");
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  const url = new URL("welcome.html", base);
  url.hash = new URLSearchParams({ type, token }).toString();
  return url.toString();
}

function response(status: number, body: unknown, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json",
      Vary: "Origin",
    },
  });
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin") ?? "";
  const allowedOrigin = Deno.env.get("STAFF_ADMIN_ALLOWED_ORIGIN") ?? "";
  if (!allowedOrigin || origin !== allowedOrigin) {
    return new Response("Forbidden", { status: 403 });
  }
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": allowedOrigin,
        "Access-Control-Allow-Headers": "authorization, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        Vary: "Origin",
      },
    });
  }
  if (request.method !== "POST")
    return response(405, { error: "Method not allowed." }, allowedOrigin);

  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return response(401, { error: "Sign in again to continue." }, allowedOrigin);

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey =
    Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const siteUrl = Deno.env.get("STAFF_ADMIN_SITE_URL");
  if (!url || !publishableKey || !serviceRoleKey || !siteUrl) {
    console.error("Staff administration function is missing Supabase configuration.");
    return response(503, { error: "Staff management is not configured." }, allowedOrigin);
  }
  try {
    const site = new URL(siteUrl);
    if (
      (site.protocol !== "https:" &&
        site.hostname !== "localhost" &&
        site.hostname !== "127.0.0.1") ||
      site.search ||
      site.hash ||
      site.origin !== allowedOrigin
    ) {
      throw new Error("Staff administration site URL is invalid.");
    }
  } catch (error) {
    console.error("Staff administration site URL is invalid:", error);
    return response(503, { error: "Staff management is not configured." }, allowedOrigin);
  }

  let raw: string;
  try {
    raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > maxBodyBytes) {
      return response(413, { error: "Request is too large." }, allowedOrigin);
    }
  } catch (error) {
    console.error("Could not read staff administration request:", error);
    return response(400, { error: "Invalid request." }, allowedOrigin);
  }

  let input: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return response(400, { error: "Invalid request." }, allowedOrigin);
    }
    input = parsed as Record<string, unknown>;
  } catch {
    return response(400, { error: "Invalid request." }, allowedOrigin);
  }

  const authClient = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: authData, error: authError } = await authClient.auth.getUser();
    if (authError || !authData.user) {
      return response(401, { error: "Sign in again to continue." }, allowedOrigin);
    }

    const { data: actor, error: actorError } = await admin
      .from("profiles")
      .select("is_active,roles(role_permissions(permissions(code)))")
      .eq("id", authData.user.id)
      .maybeSingle()
      .overrideTypes<ActorProfile, { merge: false }>();
    if (actorError) throw actorError;
    const permissions =
      actor?.roles?.role_permissions?.map(
        (row: { permissions: { code: string } | null }) => row.permissions?.code,
      ) ?? [];
    if (actor?.is_active !== true || !permissions.includes("staff.manage")) {
      return response(403, { error: "You are not allowed to manage staff." }, allowedOrigin);
    }

    if (input.action === "invite") {
      const name = typeof input.name === "string" ? input.name.trim() : "";
      const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
      const role = input.role;
      if (
        name.length < 2 ||
        name.length > 100 ||
        !emailPattern.test(email) ||
        email.length > 254 ||
        typeof role !== "string" ||
        !roles.has(role)
      ) {
        return response(400, { error: "Enter a valid name, email and staff role." }, allowedOrigin);
      }

      const { data: existing, error: existingError } = await admin
        .from("profiles")
        .select("id")
        .eq("email", email)
        .limit(1);
      if (existingError) throw existingError;
      if (existing.length) {
        return response(
          409,
          { error: "An account with that email already exists. No changes were made." },
          allowedOrigin,
        );
      }

      const { data: roleRow, error: roleError } = await admin
        .from("roles")
        .select("id")
        .eq("code", role)
        .single();
      if (roleError) throw roleError;
      const { data: generated, error: linkError } = await admin.auth.admin.generateLink({
        type: "invite",
        email,
      });
      if (linkError) {
        if (linkError.code === "email_exists") {
          return response(
            409,
            { error: "An Auth account with that email already exists. No changes were made." },
            allowedOrigin,
          );
        }
        throw linkError;
      }
      if (!generated.properties.hashed_token)
        throw new Error("Supabase did not return an invite token.");
      const link = staticWelcomeLink("invite", generated.properties.hashed_token);

      const { error: profileError } = await admin.from("profiles").insert({
        id: generated.user.id,
        role_id: roleRow.id,
        full_name: name,
        email,
        is_active: true,
      });
      if (profileError) {
        console.error("Staff profile creation failed after invite link generation:", profileError);
        return response(
          500,
          {
            error: "The staff profile could not be created. No existing Auth account was removed.",
          },
          allowedOrigin,
        );
      }
      const { error: auditError } = await admin.from("audit_logs").insert({
        actor_id: authData.user.id,
        action: "INVITE",
        table_name: "profiles",
        record_id: generated.user.id,
      });
      if (auditError) console.error("Staff invite audit record could not be created:", auditError);
      return response(
        200,
        {
          link,
          name,
          warning: auditError
            ? "Staff profile created, but its audit record could not be written."
            : undefined,
        },
        allowedOrigin,
      );
    }

    if (input.action === "reset-link") {
      if (typeof input.member !== "string" || !uuid.test(input.member)) {
        return response(400, { error: "Choose a valid staff account." }, allowedOrigin);
      }
      const { data: member, error: memberError } = await admin
        .from("profiles")
        .select("email,full_name")
        .eq("id", input.member)
        .maybeSingle();
      if (memberError) throw memberError;
      if (!member?.email)
        return response(404, { error: "No email is recorded for this account." }, allowedOrigin);

      const { data: generated, error: linkError } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: member.email,
      });
      if (linkError) throw linkError;
      if (!generated.properties.hashed_token)
        throw new Error("Supabase did not return a recovery token.");
      const link = staticWelcomeLink("recovery", generated.properties.hashed_token);
      const { error: auditError } = await admin.from("audit_logs").insert({
        actor_id: authData.user.id,
        action: "PASSWORD_LINK",
        table_name: "profiles",
        record_id: input.member,
      });
      if (auditError)
        console.error("Staff password-link audit record could not be created:", auditError);
      return response(
        200,
        {
          link,
          name: member.full_name,
          warning: auditError
            ? "Recovery link created, but its audit record could not be written."
            : undefined,
        },
        allowedOrigin,
      );
    }

    return response(400, { error: "Choose a supported staff action." }, allowedOrigin);
  } catch (error) {
    console.error("Staff administration request failed:", error);
    return response(500, { error: "The staff action could not be completed." }, allowedOrigin);
  }
});

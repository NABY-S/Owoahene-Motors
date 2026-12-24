import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/env";

/** Refreshes the session and turns away anonymous visitors to /admin early. */
export async function proxy(request: NextRequest) {
  const isLogin = ["/admin/login", "/admin/welcome"].includes(request.nextUrl.pathname);
  const toLogin = () => NextResponse.redirect(new URL("/admin/login", request.url));
  const config = supabaseConfig();
  if (!config) return isLogin ? NextResponse.next() : toLogin();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  return !data.user && !isLogin ? toLogin() : response;
}

export const config = { matcher: ["/admin/:path*"] };

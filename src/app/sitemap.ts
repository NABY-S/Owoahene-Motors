import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { data } = (await createPublicClient()
    ?.from("vehicles")
    .select("slug, updated_at")
    .eq("publication_status", "published")
    .neq("status", "archived")) ?? { data: [] };
  return [
    ...["", "/vehicles", "/contact"].map((path) => ({ url: env.NEXT_PUBLIC_SITE_URL + path })),
    ...(data ?? []).map((v) => ({
      url: `${env.NEXT_PUBLIC_SITE_URL}/vehicles/${v.slug}`,
      lastModified: v.updated_at,
    })),
  ];
}

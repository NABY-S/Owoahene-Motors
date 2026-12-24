import { NextResponse } from "next/server";
import { getBySlug } from "@/features/showroom/queries";

/** Stable address for link previews; photo links themselves expire. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const photo = (await getBySlug((await params).slug))?.photos[0];
  return photo ? NextResponse.redirect(photo.url) : new NextResponse(null, { status: 404 });
}

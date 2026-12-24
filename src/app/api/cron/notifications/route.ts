import { sendPendingEmails } from "@/lib/email";

/** For a scheduler. Requires "Authorization: Bearer $CRON_SECRET". */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Not allowed", { status: 401 });
  }
  return Response.json({ sent: await sendPendingEmails() });
}

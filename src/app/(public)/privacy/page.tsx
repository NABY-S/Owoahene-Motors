import type { Metadata } from "next";
import { getBusiness } from "@/features/settings/business";

export const metadata: Metadata = { title: "Privacy" };

export default async function PrivacyPage() {
  const business = await getBusiness();
  return (
    <div className="max-w-2xl space-y-3 text-muted">
      <h1 className="text-3xl font-bold text-body">Privacy</h1>
      <p>
        When you send a request, {business.name} keeps your name, phone number, email (if given),
        your message and any visit you ask for. We use them to answer you and arrange your visit.
      </p>
      <p>
        To limit abuse, we also keep a scrambled record of the network address a form came from.
      </p>
      <p>Saved and compared cars stay in your own browser.</p>
      <p>
        To see, correct or delete your details, call {business.phones.join(" or ")} or visit us at{" "}
        {business.location}.
      </p>
    </div>
  );
}

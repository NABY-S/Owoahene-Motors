import type { Metadata } from "next";
import { business } from "@/config/business";
import { env } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: business.name, template: `%s | ${business.name}` },
  description: `${business.name}, ${business.location}. New and used cars.`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GH">
      <body>{children}</body>
    </html>
  );
}

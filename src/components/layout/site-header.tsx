import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { getBusiness } from "@/features/settings/business";

export async function SiteHeader() {
  const business = await getBusiness();
  return (
    <header className="border-b-4 border-brand">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 p-4">
        <Link href="/">
          <Logo name={business.name} className="w-48 sm:w-64" />
        </Link>
        <div className="flex gap-6 text-sm font-semibold text-royal">
          <Link href="/vehicles">Vehicles</Link>
          <Link href="/favourites">Saved</Link>
          <Link href="/compare">Compare</Link>
          <Link href="/contact">Contact</Link>
        </div>
      </nav>
    </header>
  );
}

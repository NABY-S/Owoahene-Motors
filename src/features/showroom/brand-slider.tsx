"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";

// A logo file is shown where we have one (public/images/makes); other makes show their name.
const BRANDS: { name: string; logo?: string }[] = [
  { name: "BMW", logo: "bmw" },
  { name: "Mercedes-Benz", logo: "mercedes-benz" },
  { name: "Audi", logo: "audi" },
  { name: "Toyota", logo: "toyota" },
  { name: "Lexus", logo: "lexus" },
  { name: "Porsche", logo: "porsche" },
  { name: "Land Rover" },
  { name: "Jeep" },
  { name: "Ford" },
  { name: "Honda" },
  { name: "Hyundai" },
  { name: "Kia" },
  { name: "Nissan" },
  { name: "Volkswagen" },
];

const arrow =
  "grid size-9 shrink-0 place-items-center rounded-full border border-body/10 bg-page text-xl shadow";

export function BrandSlider({ makes }: { makes: { id: string; name: string }[] }) {
  const track = useRef<HTMLDivElement>(null);
  const move = (direction: number) => {
    const el = track.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: "smooth" });
  };
  return (
    <section aria-label="Car makes" className="mt-8 flex items-center gap-2">
      <button
        type="button"
        className={arrow}
        data-slide="-1"
        aria-label="Previous makes"
        onClick={() => move(-1)}
      >
        ‹
      </button>
      <div
        ref={track}
        data-track
        className="flex flex-1 snap-x overflow-x-auto [scrollbar-width:none]"
      >
        {BRANDS.map((brand) => {
          const make = makes.find((m) => m.name === brand.name);
          return (
            <Link
              key={brand.name}
              href={make ? `/vehicles?make=${make.id}` : "/vehicles"}
              className="grid h-28 w-40 shrink-0 snap-start place-items-center"
            >
              {brand.logo ? (
                <Image
                  src={`/images/makes/${brand.logo}.png`}
                  alt={brand.name}
                  width={150}
                  height={112}
                />
              ) : (
                <span className="font-bold tracking-wider text-muted uppercase">{brand.name}</span>
              )}
            </Link>
          );
        })}
      </div>
      <button
        type="button"
        className={arrow}
        data-slide="1"
        aria-label="Next makes"
        onClick={() => move(1)}
      >
        ›
      </button>
    </section>
  );
}

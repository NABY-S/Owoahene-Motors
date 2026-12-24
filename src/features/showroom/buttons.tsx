"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSaved, type List } from "./saved";

const small = "rounded-full border border-body/20 px-3 py-1 text-sm hover:border-brand";

export function SaveButtons({ id }: { id: string }) {
  const favourites = useSaved("favourites");
  const compare = useSaved("compare");
  const [full, setFull] = useState(false);
  const liked = favourites.ids.includes(id);
  const comparing = compare.ids.includes(id);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className={small} aria-pressed={liked} onClick={() => favourites.toggle(id)}>
        {liked ? "♥ Saved" : "♡ Save"}
      </button>
      <button
        className={small}
        aria-pressed={comparing}
        onClick={() => setFull(!compare.toggle(id))}
      >
        {comparing ? "✓ Comparing" : "Compare"}
      </button>
      {full && !comparing && compare.ids.length >= 3 && (
        <span role="alert" className="text-xs text-amber-700">
          Compare up to 3.{" "}
          <Link className="underline" href="/compare">
            Change
          </Link>
        </span>
      )}
    </div>
  );
}

/** The list lives in the browser, so put it in the address for the server to render. */
export function SyncSaved({ list, shown }: { list: List; shown: string }) {
  const { ids } = useSaved(list);
  const router = useRouter();
  const wanted = ids.join(",");
  useEffect(() => {
    if (wanted !== shown) router.replace(wanted ? `?ids=${wanted}` : "?", { scroll: false });
  }, [wanted, shown, router]);
  return null;
}

export function ShareButtons({ title }: { title: string }) {
  const [note, setNote] = useState("");
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setNote("Link copied");
    } catch {
      // The visitor closed the share sheet, or copying is blocked.
    }
  }
  return (
    <span className="flex items-center gap-2">
      <button className={small} onClick={share}>
        Share
      </button>
      <span role="status" className="text-xs text-muted">
        {note}
      </span>
    </span>
  );
}

export function Gallery({
  photos,
  title,
}: {
  photos: { url: string; caption: string }[];
  title: string;
}) {
  const [index, setIndex] = useState(0);
  const photo = photos[index] ?? photos[0];
  if (!photo) {
    return (
      <div className="grid aspect-[4/3] place-items-center rounded-2xl bg-panel text-muted">
        Photos coming soon
      </div>
    );
  }
  return (
    <figure>
      {/* Signed links expire, so the image optimiser is not used. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo.url}
        alt={photo.caption || title}
        className="aspect-[4/3] w-full rounded-2xl object-cover"
      />
      {photo.caption && (
        <figcaption className="mt-1 text-sm text-muted">{photo.caption}</figcaption>
      )}
      {photos.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {photos.map((p, i) => (
            <button
              key={p.url}
              onClick={() => setIndex(i)}
              aria-label={`Photo ${i + 1}`}
              className="shrink-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.url}
                alt=""
                className={`h-16 w-24 rounded-lg object-cover ${i === index ? "ring-2 ring-brand" : "opacity-70"}`}
              />
            </button>
          ))}
        </div>
      )}
    </figure>
  );
}

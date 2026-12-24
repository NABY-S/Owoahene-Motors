"use client";

import { useSyncExternalStore } from "react";

export type List = "favourites" | "compare";
export const LIMITS: Record<List, number> = { favourites: 50, compare: 3 };
const EVENT = "saved-change";

function read(list: List) {
  try {
    return localStorage.getItem(`om-${list}`) ?? "";
  } catch {
    return "";
  }
}

function subscribe(done: () => void) {
  window.addEventListener(EVENT, done);
  window.addEventListener("storage", done);
  return () => {
    window.removeEventListener(EVENT, done);
    window.removeEventListener("storage", done);
  };
}

/** Returns the saved ids and a toggle. `false` from toggle means the list is full. */
export function useSaved(list: List) {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(list),
    () => "",
  );
  const ids = raw ? raw.split(",") : [];
  function toggle(id: string) {
    const now = read(list).split(",").filter(Boolean);
    if (!now.includes(id) && now.length >= LIMITS[list]) return false;
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    try {
      localStorage.setItem(`om-${list}`, next.join(","));
    } catch {
      return false;
    }
    window.dispatchEvent(new Event(EVENT));
    return true;
  }
  return { ids, toggle };
}

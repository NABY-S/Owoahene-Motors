"use client";

import { useEffect } from "react";
import { recordView } from "./view-action";

/** Counts one view per car per browser session. */
export function RecordView({ id }: { id: string }) {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(`om-viewed-${id}`)) return;
      sessionStorage.setItem(`om-viewed-${id}`, "1");
    } catch {
      return;
    }
    void recordView(id);
  }, [id]);
  return null;
}

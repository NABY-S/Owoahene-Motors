"use client";

import { useState } from "react";
import { uploadPhoto } from "./actions";

/** Shrinks a photo in the browser. Re-encoding also drops camera data such as GPS location. */
async function shrink(file: File) {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("conversion failed");
  return new File([blob], file.name, { type: "image/jpeg" });
}

export function PhotoUploader({ vehicleId }: { vehicleId: string }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    const problems: string[] = [];
    setBusy(true);
    for (const [i, file] of files.entries()) {
      setNote(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const form = new FormData();
        form.set("photo", await shrink(file));
        const result = await uploadPhoto(vehicleId, form);
        if (result.error) problems.push(result.error);
      } catch {
        problems.push(`${file.name} could not be uploaded.`);
      }
    }
    input.value = "";
    setNote(problems.join(" "));
    setBusy(false);
  }

  return (
    <label className="block text-sm text-muted">
      Add photos (you can choose several)
      <input
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        onChange={(event) => upload(event.target)}
        className="mt-1 block"
      />
      <span role="status">{note}</span>
    </label>
  );
}

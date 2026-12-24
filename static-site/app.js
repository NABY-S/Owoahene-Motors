"use strict";

(() => {
  const status = document.getElementById("status");
  const container = document.getElementById("vehicles");
  const more = document.getElementById("more");
  const config = window.OWOAHENE_CONFIG;
  if (!config || !window.supabase?.createClient) {
    status.textContent = "The catalogue is not configured. Please contact the dealership.";
    return;
  }

  const client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const pageSize = 12;
  let offset = 0;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function renderVehicle(vehicle, photo) {
    const model = vehicle.vehicle_models;
    const title = `${vehicle.year} ${model.vehicle_brands.name} ${model.name}${vehicle.trim ? ` ${vehicle.trim}` : ""}`;
    const card = element(
      "article",
      null,
      "overflow-hidden rounded-2xl border border-body/10 bg-panel",
    );
    if (photo) {
      const image = element("img", null, "aspect-[4/3] w-full object-cover");
      image.src = photo;
      image.alt = title;
      image.loading = "lazy";
      card.append(image);
    } else {
      card.append(
        element("div", "Photos coming soon", "grid aspect-[4/3] place-items-center text-muted"),
      );
    }
    const details = element("div", null, "space-y-2 p-4");
    details.append(element("h2", title, "font-semibold"));
    details.append(
      element(
        "p",
        new Intl.NumberFormat("en-GH", {
          style: "currency",
          currency: vehicle.currency,
          maximumFractionDigits: 0,
        }).format(vehicle.price),
        "text-xl font-bold text-brand",
      ),
    );
    details.append(
      element(
        "p",
        [
          vehicle.mileage_km === null ? null : `${vehicle.mileage_km.toLocaleString("en-GH")} km`,
          vehicle.transmission_types?.name,
          vehicle.fuel_types?.name,
        ]
          .filter(Boolean)
          .join(" · "),
        "text-sm text-muted",
      ),
    );
    details.append(element("p", vehicle.status.replaceAll("_", " "), "text-sm capitalize"));
    card.append(details);
    return card;
  }

  async function load() {
    more.disabled = true;
    status.textContent = "Loading vehicles...";
    try {
      const result = await client
        .from("vehicles")
        .select(
          "id,year,trim,price,currency,mileage_km,status,vehicle_models!inner(name,vehicle_brands(name)),transmission_types(name),fuel_types(name),vehicle_images(storage_path,is_primary,position)",
        )
        .eq("publication_status", "published")
        .neq("status", "archived")
        .order("published_at", { ascending: false })
        .order("id")
        .range(offset, offset + pageSize - 1);
      if (result.error) throw result.error;
      const paths = result.data.map((vehicle) => {
        const images = [...vehicle.vehicle_images].sort(
          (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position,
        );
        return images[0]?.storage_path ?? null;
      });
      const requested = paths.filter(Boolean);
      let photos = new Map();
      if (requested.length) {
        const signed = await client.storage.from("vehicle-media").createSignedUrls(requested, 3600);
        if (signed.error) throw signed.error;
        if (signed.data.some((image) => image.error || !image.signedUrl)) {
          throw new Error("Some vehicle photos could not be loaded.");
        }
        photos = new Map(signed.data.map((image) => [image.path, image.signedUrl]));
      }
      result.data.forEach((vehicle, index) => {
        container.append(renderVehicle(vehicle, photos.get(paths[index]) ?? null));
      });
      offset += result.data.length;
      more.hidden = result.data.length < pageSize;
      status.textContent = offset ? "" : "No vehicles are currently published.";
    } catch (error) {
      console.error("Could not load the catalogue:", error);
      status.textContent = "The catalogue could not be loaded. Please try again.";
      more.hidden = false;
      more.textContent = "Try again";
      return;
    } finally {
      more.disabled = false;
    }
    more.textContent = "Load more";
  }

  more.addEventListener("click", load);
  void load();
})();

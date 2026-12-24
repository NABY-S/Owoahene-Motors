const TABLES = [
  { table: "vehicle_brands", label: "Makes" },
  {
    table: "vehicle_models",
    label: "Models",
    parentTable: "vehicle_brands",
    parentColumn: "brand_id",
  },
  { table: "vehicle_categories", label: "Categories" },
  { table: "vehicle_body_types", label: "Body types" },
  { table: "vehicle_conditions", label: "Conditions" },
  { table: "fuel_types", label: "Fuel types" },
  { table: "transmission_types", label: "Transmissions" },
  { table: "drivetrain_types", label: "Drivetrains" },
  { table: "colours", label: "Colours" },
  { table: "feature_categories", label: "Feature groups" },
  {
    table: "vehicle_features",
    label: "Features",
    parentTable: "feature_categories",
    parentColumn: "category_id",
  },
];

function node(tag, text = null, className = "") {
  const item = document.createElement(tag);
  if (text !== null) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function option(select, value, label, selected = false) {
  const item = node("option", label);
  item.value = value;
  item.selected = selected;
  select.append(item);
}

function operationError(error, operation) {
  console.error(`Catalogue ${operation} failed:`, error);
  if (error?.code === "23505") return "A record with that name already exists.";
  if (error?.code === "42501" || error?.statusCode === 403) {
    return `Supabase denied ${operation}. Confirm your inventory permission and deployed RLS policies.`;
  }
  return `${operation} failed. Check your connection and Supabase permissions, then retry.`;
}

export async function renderCatalogue(root, client, staff, isCurrent = () => true) {
  root.replaceChildren();
  if (!staff?.permissions?.includes("inventory.manage")) {
    root.append(
      node("p", "Your staff account cannot manage vehicle catalogue values.", "text-red-700"),
    );
    return;
  }
  root.append(node("h1", "Makes and specifications", "mb-4 text-2xl font-bold"));
  root.append(
    node(
      "p",
      "Manage makes, models, categories, features and vehicle lookup values. Deactivate unused choices instead of deleting records.",
      "mb-5 text-sm text-muted",
    ),
  );
  const tableField = node("label", "Catalogue", "mb-4 block text-sm text-muted");
  const tableSelect = node(
    "select",
    null,
    "mt-1 block w-full max-w-sm rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
  );
  TABLES.forEach((entry) => option(tableSelect, entry.table, entry.label));
  tableField.append(tableSelect);
  const region = node("section", null);
  region.setAttribute("aria-live", "polite");
  root.append(tableField, region);

  const inputClass = "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body";
  let loadGeneration = 0;

  const loadTable = async (notice = "") => {
    const request = ++loadGeneration;
    const requestTable = TABLES.find((entry) => entry.table === tableSelect.value);
    if (!requestTable) {
      region.replaceChildren(node("p", "Choose a catalogue.", "text-red-700"));
      return;
    }
    region.replaceChildren(
      node("p", `Loading ${requestTable.label.toLowerCase()}...`, "text-muted"),
    );
    try {
      const [rowsResult, parentsResult] = await Promise.all([
        client.from(requestTable.table).select("*").order("name"),
        requestTable.parentTable
          ? client.from(requestTable.parentTable).select("id,name,is_active").order("name")
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (rowsResult.error) throw rowsResult.error;
      if (parentsResult.error) throw parentsResult.error;
      if (!isCurrent() || request !== loadGeneration || tableSelect.value !== requestTable.table) {
        return;
      }

      const rows = rowsResult.data ?? [];
      const parents = parentsResult.data ?? [];
      region.replaceChildren();
      if (notice) region.append(node("p", notice, "mb-3 text-emerald-700"));

      const addForm = node(
        "form",
        null,
        "mb-6 grid gap-3 rounded-xl border border-body/10 p-4 sm:grid-cols-3",
      );
      const nameLabel = node("label", "Name", "text-sm text-muted");
      const nameInput = node("input", null, inputClass);
      nameInput.name = "name";
      nameInput.maxLength = 80;
      nameInput.required = true;
      nameLabel.append(nameInput);
      addForm.append(nameLabel);
      let parentInput = null;
      if (requestTable.parentTable) {
        const parentLabel = node(
          "label",
          requestTable.parentTable === "vehicle_brands" ? "Make" : "Feature group",
          "text-sm text-muted",
        );
        parentInput = node("select", null, inputClass);
        parentInput.name = requestTable.parentColumn;
        parentInput.required = true;
        option(parentInput, "", "Choose…", true);
        parents
          .filter((parent) => parent.is_active)
          .forEach((parent) => option(parentInput, parent.id, parent.name));
        parentLabel.append(parentInput);
        addForm.append(parentLabel);
      }
      const addButton = node(
        "button",
        "Add value",
        "self-end rounded-full bg-brand px-5 py-2 font-semibold text-page disabled:opacity-50",
      );
      addButton.type = "submit";
      addForm.append(addButton);
      const addStatus = node("p", "", "sm:col-span-3 text-sm");
      addStatus.setAttribute("role", "status");
      addForm.append(addStatus);
      addForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const name = nameInput.value.trim();
        if (!name || name.length > 80 || (parentInput && !parentInput.value)) {
          addStatus.className = "sm:col-span-3 text-sm text-red-700";
          addStatus.textContent = "Enter a name of at most 80 characters and choose its parent.";
          return;
        }
        addButton.disabled = true;
        addStatus.className = "sm:col-span-3 text-sm text-muted";
        addStatus.textContent = "Saving...";
        const row = { name, is_active: true };
        if (parentInput) row[requestTable.parentColumn] = parentInput.value;
        try {
          const result = await client.from(requestTable.table).insert(row).select("id").single();
          if (result.error) throw result.error;
          if (!isCurrent() || tableSelect.value !== requestTable.table) return;
          await loadTable("Catalogue value added.");
        } catch (error) {
          if (!isCurrent() || tableSelect.value !== requestTable.table) return;
          addStatus.className = "sm:col-span-3 text-sm text-red-700";
          addStatus.textContent = operationError(error, "adding catalogue value");
          addButton.disabled = false;
        }
      });
      region.append(addForm);

      if (!rows.length) {
        region.append(node("p", "No catalogue values exist yet.", "text-muted"));
        return;
      }
      const list = node("div", null, "space-y-3");
      rows.forEach((row) => {
        const form = node(
          "form",
          null,
          "grid gap-3 rounded-xl border border-body/10 p-4 sm:grid-cols-4",
        );
        const label = node("label", "Name", "text-sm text-muted");
        const input = node("input", null, inputClass);
        input.name = "name";
        input.value = row.name;
        input.maxLength = 80;
        input.required = true;
        label.append(input);
        form.append(label);
        let parentSelect = null;
        if (requestTable.parentTable) {
          const parentLabel = node(
            "label",
            requestTable.parentTable === "vehicle_brands" ? "Make" : "Feature group",
            "text-sm text-muted",
          );
          parentSelect = node("select", null, inputClass);
          parentSelect.name = requestTable.parentColumn;
          parentSelect.required = true;
          parents.forEach((parent) => {
            if (parent.is_active || parent.id === row[requestTable.parentColumn]) {
              option(
                parentSelect,
                parent.id,
                `${parent.name}${parent.is_active ? "" : " (inactive)"}`,
                parent.id === row[requestTable.parentColumn],
              );
            }
          });
          parentLabel.append(parentSelect);
          form.append(parentLabel);
        }
        const activeLabel = node(
          "label",
          "",
          "flex items-center gap-2 self-end pb-2 text-sm text-muted",
        );
        const activeInput = node("input");
        activeInput.type = "checkbox";
        activeInput.name = "is_active";
        activeInput.checked = row.is_active;
        activeLabel.append(activeInput, document.createTextNode("Active"));
        form.append(activeLabel);
        const rowActions = node("div", null, "flex items-end gap-2");
        const saveButton = node(
          "button",
          "Save",
          "rounded-full border border-muted/40 px-4 py-2 disabled:opacity-50",
        );
        saveButton.type = "submit";
        rowActions.append(saveButton);
        form.append(rowActions);
        const rowStatus = node("p", "", "sm:col-span-4 text-sm");
        rowStatus.setAttribute("role", "status");
        form.append(rowStatus);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const updatedName = input.value.trim();
          if (!updatedName || updatedName.length > 80 || (parentSelect && !parentSelect.value)) {
            rowStatus.className = "sm:col-span-4 text-sm text-red-700";
            rowStatus.textContent = "Enter a name of at most 80 characters and choose its parent.";
            return;
          }
          saveButton.disabled = true;
          rowStatus.className = "sm:col-span-4 text-sm text-muted";
          rowStatus.textContent = "Saving...";
          const patch = { name: updatedName, is_active: activeInput.checked };
          if (parentSelect) patch[requestTable.parentColumn] = parentSelect.value;
          try {
            const result = await client
              .from(requestTable.table)
              .update(patch)
              .eq("id", row.id)
              .select("id")
              .single();
            if (result.error) throw result.error;
            if (!isCurrent() || tableSelect.value !== requestTable.table) return;
            await loadTable("Catalogue value updated.");
          } catch (error) {
            if (!isCurrent() || tableSelect.value !== requestTable.table) return;
            rowStatus.className = "sm:col-span-4 text-sm text-red-700";
            rowStatus.textContent = operationError(error, "updating catalogue value");
            saveButton.disabled = false;
          }
        });
        list.append(form);
      });
      region.append(list);
    } catch (error) {
      if (!isCurrent() || request !== loadGeneration) return;
      region.replaceChildren(
        node("p", operationError(error, "loading catalogue values"), "text-red-700"),
      );
      const retry = node("button", "Retry", "mt-3 rounded-full border border-muted/40 px-4 py-2");
      retry.type = "button";
      retry.addEventListener("click", () => void loadTable());
      region.append(retry);
    }
  };

  tableSelect.addEventListener("change", () => void loadTable());
  await loadTable();
}

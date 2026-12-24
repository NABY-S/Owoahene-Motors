import { getStaff, StaffAccessError } from "./auth.js";
import { disposeInventory, renderInventory } from "./inventory.js";
import { renderCatalogue } from "./catalogue.js";

const login = document.querySelector("#login");
const form = document.querySelector("#login-form");
const loginButton = document.querySelector("#login-button");
const dashboard = document.querySelector("#dashboard");
const message = document.querySelector("#message");
const retry = document.querySelector("#retry");
const signOut = document.querySelector("#sign-out");
const content = document.querySelector("#admin-content");
const navigation = document.querySelector("#admin-nav");
let generation = 0;
let staffClient;
let currentStaff;
let retryAction;
let signingOut = false;
let moduleGeneration = 0;

const reports = {
  inventory: "Inventory",
  sales: "Sales",
  revenue: "Revenue summary",
  enquiries: "Enquiries",
  appointments: "Appointments",
  brands: "Brand performance",
  models: "Model performance",
  salespeople: "Salesperson performance",
  conversion: "Conversion rates",
  most_viewed: "Most viewed vehicles",
  most_enquired: "Most enquired-about vehicles",
  stock_brands: "Stock by make",
  stock_categories: "Stock by category",
};

const modules = [
  { view: "dashboard", label: "Dashboard" },
  { view: "inventory", label: "Vehicle inventory", permission: "inventory.manage" },
  { view: "catalogue", label: "Makes and specifications", permission: "inventory.manage" },
  { view: "enquiries", label: "Enquiries", permission: "crm" },
  { view: "customers", label: "Customers", permission: "crm" },
  { view: "appointments", label: "Appointments", permission: "crm" },
  { view: "reservations", label: "Reservations", permission: "sales" },
  { view: "sales", label: "Sales", permission: "sales" },
  { view: "staff", label: "Staff management", permission: "staff.manage" },
  { view: "reports", label: "Reports", permission: "reports.view" },
  { view: "content", label: "Website content", permission: "content.manage" },
  { view: "notifications", label: "Notifications" },
  { view: "audit", label: "Audit log", permission: "audit.view" },
  { view: "settings", label: "Settings" },
];

function hasPermission(permission) {
  if (permission === "crm") {
    return currentStaff.permissions.some((item) => item.startsWith("crm."));
  }
  if (permission === "sales") {
    return (
      currentStaff.permissions.includes("sales.manage") ||
      currentStaff.permissions.some((item) => item.startsWith("crm."))
    );
  }
  return !permission || currentStaff.permissions.includes(permission);
}

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== null) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function showMessage(text, isError = false) {
  content.replaceChildren(node("p", text, isError ? "text-red-700" : "text-muted"));
}

function defaultRange() {
  const today = new Date();
  const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1));
  return {
    from: from.toISOString().slice(0, 10),
    to: today.toISOString().slice(0, 10),
  };
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "2000-01-01" || value >= "2101-01-01") {
    return false;
  }
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

async function runReport(name, from, to) {
  if (!Object.hasOwn(reports, name)) throw new Error("Choose a supported report.");
  if (!validDate(from) || !validDate(to) || from > to) {
    throw new Error("Choose a valid date range.");
  }
  const result = await staffClient.rpc("run_report", {
    report: name,
    date_from: from,
    date_to: to,
  });
  if (result.error) throw result.error;
  if (!Array.isArray(result.data)) throw new Error("The report returned an invalid response.");
  return result.data;
}

function renderRows(rows) {
  if (!rows.length) return node("p", "No records for this date range.", "text-muted");
  const table = node("table", null, "w-full border-collapse text-left text-sm");
  const headings = Object.keys(rows[0]);
  const header = node("tr", null, "border-b border-body/15");
  headings.forEach((heading) =>
    header.append(node("th", heading.replaceAll("_", " "), "p-2 capitalize")),
  );
  const head = node("thead", null);
  head.append(header);
  const body = node("tbody", null);
  rows.forEach((row) => {
    const line = node("tr", null, "border-b border-body/10");
    headings.forEach((heading) => {
      line.append(node("td", row[heading] === null ? "" : String(row[heading]), "p-2"));
    });
    body.append(line);
  });
  table.append(head, body);
  const wrapper = node(
    "div",
    null,
    "mt-4 overflow-x-auto rounded-xl border border-body/10 bg-panel",
  );
  wrapper.append(table);
  return wrapper;
}

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function toCsv(rows) {
  if (!rows.length) return "No data\r\n";
  const columns = Object.keys(rows[0]);
  return (
    [columns, ...rows.map((row) => columns.map((column) => row[column]))]
      .map((line) => line.map(csvCell).join(","))
      .join("\r\n") + "\r\n"
  );
}

function renderReports(initialName = "revenue") {
  content.replaceChildren();
  content.append(node("h1", "Reports", "mb-5 text-2xl font-bold"));
  const range = defaultRange();
  const form = node("form", null, "flex flex-wrap items-end gap-3 text-sm");
  const selectorLabel = node("label", "Report");
  const selector = node(
    "select",
    null,
    "mt-1 block rounded-lg border border-body/15 bg-panel px-3 py-2",
  );
  selector.name = "report";
  Object.entries(reports).forEach(([value, label]) => {
    const option = node("option", label);
    option.value = value;
    selector.append(option);
  });
  selector.value = initialName;
  selectorLabel.append(selector);
  form.append(selectorLabel);
  for (const [name, title, value] of [
    ["from", "From", range.from],
    ["to", "To", range.to],
  ]) {
    const label = node("label", title);
    const input = node(
      "input",
      null,
      "mt-1 block rounded-lg border border-body/15 bg-panel px-3 py-2",
    );
    input.type = "date";
    input.name = name;
    input.required = true;
    input.value = value;
    label.append(input);
    form.append(label);
  }
  const submit = node(
    "button",
    "Run report",
    "rounded-full bg-brand px-5 py-2 font-semibold text-page",
  );
  submit.type = "submit";
  form.append(submit);
  const download = node("button", "Download CSV", "rounded-full border border-muted/40 px-5 py-2");
  download.type = "button";
  download.disabled = true;
  form.append(download);
  const result = node("section", null, "mt-6");
  result.setAttribute("aria-live", "polite");
  content.append(form, result);
  let latestRows = [];
  let requestGeneration = 0;

  const load = async () => {
    const request = ++requestGeneration;
    submit.disabled = true;
    download.disabled = true;
    result.replaceChildren(node("p", "Loading report...", "text-muted"));
    try {
      const rows = await runReport(
        selector.value,
        form.elements.from.value,
        form.elements.to.value,
      );
      if (request !== requestGeneration) return;
      latestRows = rows;
      result.replaceChildren(renderRows(rows));
      download.disabled = false;
    } catch (error) {
      if (request !== requestGeneration) return;
      console.error("Could not load report:", error);
      result.replaceChildren(
        node("p", "The report could not be loaded or access was denied.", "text-red-700"),
      );
    } finally {
      if (request === requestGeneration) submit.disabled = false;
    }
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void load();
  });
  download.addEventListener("click", () => {
    const blob = new Blob([toCsv(latestRows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = node("a", null);
    link.href = url;
    link.download = `${selector.value}-${form.elements.from.value}-${form.elements.to.value}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  void load();
}

async function renderDashboard() {
  content.replaceChildren();
  content.append(node("h1", `Welcome, ${currentStaff.fullName}`, "mb-5 text-2xl font-bold"));
  if (!currentStaff.permissions.includes("reports.view")) {
    content.append(node("p", "Use the staff tools available to your role.", "text-muted"));
    return;
  }
  content.append(
    node(
      "p",
      "Current dealership data from Supabase; values are not sample statistics.",
      "mb-4 text-muted",
    ),
  );
  const range = defaultRange();
  const output = node("div", null, "grid gap-4");
  content.append(output);
  try {
    const reportNames = [
      "inventory",
      "enquiries",
      "revenue",
      "stock_brands",
      "stock_categories",
      "most_viewed",
      "most_enquired",
    ];
    const results = await Promise.all(
      reportNames.map((name) => runReport(name, range.from, range.to)),
    );
    const section = node("section", null, "grid gap-4 lg:grid-cols-2");
    results.forEach((rows, index) => {
      const name = reportNames[index];
      const panel = node("article", null, "min-w-0 rounded-xl border border-body/10 bg-panel p-4");
      panel.append(node("h2", reports[name], "mb-3 font-semibold"));
      panel.append(renderRows(rows));
      section.append(panel);
    });
    output.replaceChildren(section);
  } catch (error) {
    console.error("Could not load dashboard reports:", error);
    output.replaceChildren(
      node("p", "Live dashboard data is unavailable or report access was denied.", "text-red-700"),
    );
  }
}

function renderModule(view) {
  const section = ++moduleGeneration;
  if (view !== "inventory") disposeInventory();
  if (view === "dashboard") {
    void renderDashboard();
    return;
  }
  if (view === "inventory" && hasPermission("inventory.manage")) {
    void renderInventory(content, staffClient, currentStaff, () => section === moduleGeneration);
    return;
  }
  if (view === "catalogue" && hasPermission("inventory.manage")) {
    void renderCatalogue(content, staffClient, currentStaff, () => section === moduleGeneration);
    return;
  }
  if (view === "reports" && hasPermission("reports.view")) {
    renderReports();
    return;
  }
  const selected = modules.find((item) => item.view === view);
  if (!selected || !hasPermission(selected.permission)) {
    showMessage("This staff account is not permitted to open that section.", true);
    return;
  }
  content.replaceChildren(node("h1", selected.label, "mb-5 text-2xl font-bold"));
  content.append(
    node(
      "p",
      "This section is not enabled in the static build. Administrative writes remain unavailable until deployed Supabase RLS and function permissions are verified.",
      "max-w-3xl rounded-xl border border-amber-700/30 bg-panel p-4 text-amber-900",
    ),
  );
}

function renderNavigation() {
  navigation.replaceChildren();
  modules
    .filter((item) => hasPermission(item.permission))
    .forEach((item) => {
      const link = node("a", item.label, "rounded-lg px-3 py-2 hover:bg-body/10");
      link.href = `?view=${encodeURIComponent(item.view)}`;
      if (new URLSearchParams(location.search).get("view") === item.view) {
        link.setAttribute("aria-current", "page");
      }
      navigation.append(link);
    });
}

navigation.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link || !navigation.contains(link)) return;
  event.preventDefault();
  const view = new URL(link.href).searchParams.get("view") ?? "dashboard";
  history.pushState({ view }, "", link.href);
  renderModule(view);
  renderNavigation();
});

function clearDashboard() {
  ++moduleGeneration;
  disposeInventory();
  dashboard.hidden = true;
  document.querySelector("#staff-name").textContent = "";
  document.querySelector("#staff-role").textContent = "";
  content.replaceChildren();
  currentStaff = null;
}

async function checkAccess() {
  if (signingOut) return;
  const current = ++generation;
  clearDashboard();
  login.hidden = true;
  retry.hidden = true;
  message.textContent = "Checking staff access...";
  try {
    const staff = await getStaff(staffClient);
    if (current !== generation) return;
    if (!staff) {
      login.hidden = false;
      message.textContent = "";
      return;
    }
    currentStaff = staff;
    document.querySelector("#staff-name").textContent = staff.fullName;
    document.querySelector("#staff-role").textContent = staff.roleName;
    dashboard.hidden = false;
    message.textContent = "";
    renderNavigation();
    renderModule(new URLSearchParams(location.search).get("view") ?? "dashboard");
  } catch (error) {
    if (current !== generation) return;
    if (error instanceof StaffAccessError) {
      await signOutCurrent(error.message);
    } else {
      login.hidden = false;
      message.textContent =
        "Unable to verify staff access. Check your connection and configuration.";
      retryAction = checkAccess;
      retry.hidden = false;
    }
  }
}

async function signOutCurrent(successMessage = "") {
  const current = ++generation;
  signingOut = true;
  clearDashboard();
  login.hidden = true;
  retry.hidden = true;
  message.textContent = "Signing out...";
  try {
    const result = await staffClient.auth.signOut({ scope: "local" });
    if (result.error) throw result.error;
    if (current !== generation) return;
    signingOut = false;
    login.hidden = false;
    message.textContent = successMessage;
  } catch {
    if (current !== generation) return;
    message.textContent = "Sign-out failed. Check your connection and retry.";
    retryAction = () => signOutCurrent(successMessage);
    retry.hidden = false;
  }
}

try {
  const config = window.OWOAHENE_CONFIG;
  if (!config?.url || !config.publishableKey || !window.supabase) {
    throw new Error("Supabase configuration is missing.");
  }
  staffClient = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { storage: window.sessionStorage },
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    ++generation;
    clearDashboard();
    retry.hidden = true;
    loginButton.disabled = true;
    message.textContent = "Signing in...";
    const values = new FormData(form);
    try {
      const result = await staffClient.auth.signInWithPassword({
        email: String(values.get("email")).trim(),
        password: String(values.get("password")),
      });
      form.elements.password.value = "";
      if (result.error) {
        message.textContent = "Sign-in failed. Check your credentials and connection.";
        return;
      }
      await checkAccess();
    } catch {
      message.textContent = "Sign-in failed. Check your connection and try again.";
    } finally {
      form.elements.password.value = "";
      loginButton.disabled = false;
    }
  });

  signOut.addEventListener("click", () => void signOutCurrent());
  window.addEventListener("popstate", () => {
    if (!currentStaff) return;
    renderNavigation();
    renderModule(new URLSearchParams(location.search).get("view") ?? "dashboard");
  });

  retry.addEventListener("click", () => void retryAction());
  document.addEventListener("visibilitychange", () => {
    if (signingOut) return;
    if (document.visibilityState === "visible") void checkAccess();
    else {
      ++generation;
      clearDashboard();
    }
  });
  window.setInterval(() => {
    if (document.visibilityState === "visible" && !dashboard.hidden) void checkAccess();
  }, 60000);
  void checkAccess();
} catch {
  message.textContent = "Supabase configuration or browser session storage is unavailable.";
}

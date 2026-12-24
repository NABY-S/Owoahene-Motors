// Small helpers so the preview pages behave sensibly without a database.
const note = document.getElementById("note");
const base = note.textContent;
const page = document.body.dataset.page;
const staff = page.startsWith("admin/");
const root = document.body.dataset.root;
let timer;
function say(text) {
  note.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => (note.textContent = base), 3500);
}
function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}
const picks = { saved: load("saved"), compared: load("compared") };
function keep(key) {
  try {
    localStorage.setItem(key, JSON.stringify(picks[key]));
  } catch {
    // Some browsers block storage for files; choices then last for this page only.
  }
}
// The same car must have the same name whichever folder the current page is in.
const carOf = (button) => {
  const href = button.closest("article")?.querySelector("a").getAttribute("href");
  if (!href) return page;
  return "cars/" + href.split("/").pop();
};
function mark() {
  for (const button of document.querySelectorAll("button")) {
    const car = carOf(button);
    if (/Save/.test(button.textContent))
      button.textContent = picks.saved.includes(car) ? "♥ Saved" : "♡ Save";
    else if (/Compar/.test(button.textContent))
      button.textContent = picks.compared.includes(car) ? "Comparing" : "Compare";
  }
}
function parse(html) {
  return new DOMParser().parseFromString(html, "text/html");
}
function element(tag, text, classes = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = classes;
  return el;
}
const list = document.getElementById("list");
if (list && page === "saved.html") {
  const cards = [...parse(window.CARS.list).querySelectorAll("article")].filter((card) =>
    picks.saved.includes(card.querySelector("a").getAttribute("href")),
  );
  const grid = element("div", "", "grid gap-6 sm:grid-cols-2 lg:grid-cols-3");
  grid.append(...cards);
  list.append(
    element("h1", "Saved cars", "mb-6 text-3xl font-bold"),
    cards.length ? grid : element("p", "No saved cars yet. Press Save on a car."),
  );
}
if (list && page === "compare.html") {
  const cars = picks.compared
    .filter((file) => window.CARS.cars[file])
    .map((file) => {
      const doc = parse(window.CARS.cars[file]);
      const price = doc.querySelector("main").textContent.match(/GH₵\s?[\d,]+/);
      const specs = { Price: price ? price[0] : "-" };
      for (const term of doc.querySelectorAll("dt"))
        specs[term.textContent] = term.nextElementSibling.textContent;
      return { file, title: doc.querySelector("h1").textContent, specs };
    });
  list.append(element("h1", "Compare cars", "mb-6 text-3xl font-bold"));
  if (!cars.length) list.append(element("p", "Press Compare on up to three cars."));
  else {
    const table = element("table", "", "w-full text-left");
    const head = table.insertRow();
    head.insertCell();
    for (const car of cars) {
      const link = element("a", car.title, "font-bold text-royal underline");
      link.href = car.file;
      head.insertCell().append(link);
    }
    for (const key of Object.keys(cars[0].specs)) {
      const row = table.insertRow();
      row.className = "border-t border-body/10";
      row.insertCell().textContent = key;
      for (const car of cars) row.insertCell().textContent = car.specs[key] || "-";
    }
    list.append(table);
  }
}
mark();

if (page === "admin/index.html") {
  for (const input of document.querySelectorAll("input[name=email], input[name=password]")) {
    input.value = "";
    input.disabled = true;
    input.required = false;
    input.placeholder = "Not needed in the demo";
  }
}

document.addEventListener(
  "submit",
  (event) => {
    event.preventDefault();
    if (page !== "admin/index.html")
      return say(staff ? "Demo only: nothing is saved." : "This works once the database is set up.");
    const cover = element("div", "", "fixed inset-0 z-50 grid place-items-center bg-page");
    cover.append(document.querySelector(".animate-spin").parentElement.cloneNode(true));
    document.body.append(cover);
    setTimeout(() => (location.href = "dashboard.html"), 1600);
  },
  true,
);
document.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  const button = event.target.closest("button");
  if (link?.hasAttribute("data-off")) {
    event.preventDefault();
    say("That page works once the database is set up.");
  }
  if (!button) return;
  if (button.dataset.slide) {
    const track = button.parentElement.querySelector("[data-track]");
    track.scrollBy({ left: button.dataset.slide * track.clientWidth * 0.8, behavior: "smooth" });
    return;
  }
  const text = button.textContent.trim();
  if (text === "Sign in") return;
  event.preventDefault();
  if (text === "Sign out") return void (location.href = root + "admin/index.html");
  const key = /Save/.test(text) ? "saved" : /Compar/.test(text) ? "compared" : null;
  if (key) {
    const car = carOf(button);
    const chosen = picks[key];
    if (chosen.includes(car)) chosen.splice(chosen.indexOf(car), 1);
    else if (key === "compared" && chosen.length >= 3) return say("Compare up to 3.");
    else chosen.push(car);
    keep(key);
    return mark();
  }
  const thumb = button.querySelector("img");
  const main = document.querySelector("main img");
  if (thumb && main && thumb !== main) main.src = thumb.src;
  else say(staff ? "Demo only: nothing is saved." : "This works once the database is set up.");
});

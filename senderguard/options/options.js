"use strict";

const $ = (id) => document.getElementById(id);
const send = (msg) => messenger.runtime.sendMessage(msg);

let state = { trusted: [], blocked: [], settings: {}, identities: [] };
let scanTimer = null;

function setMsgEl(p, text, kind) {
  p.textContent = text || "";
  p.className = p.className.split(" ").filter(c => c !== "error" && c !== "ok").join(" ") + (kind ? " " + kind : "");
}
const setMsg = (id, text, kind) => setMsgEl($(id), text, kind);

function splitInput(text) {
  return String(text).split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
}

/* ---------------- Listen (Vertrauen & Sperre) ---------------- */

const LIST_TEXT = {
  trusted: {
    added: n => `${n} zur Vertrauensliste hinzugefügt`,
    removed: e => `„${e}“ entfernt – Mails dieses Absenders werden wieder rot markiert.`,
    moved: "falls gesperrt, wurde die Sperre aufgehoben"
  },
  blocked: {
    added: n => `${n} gesperrt – vorhandene Mails werden weggeräumt`,
    removed: e => `„${e}“ entsperrt – neue Mails kommen wieder an (rot markiert).`,
    moved: "falls vertraut, wurde das Vertrauen entzogen"
  }
};

function setupList(section) {
  const list = section.dataset.list;
  const q = (sel) => section.querySelector(sel);
  const msg = q(".add-msg");

  async function add(entries) {
    if (!entries.length) return null;
    const res = await send({ type: "vl-add", list, entries });
    const parts = [];
    if (res.added.length) parts.push(LIST_TEXT[list].added(res.added.length));
    const dupes = entries.length - res.added.length - res.invalid.length;
    if (dupes > 0) parts.push(`${dupes} war(en) schon auf der Liste`);
    if (res.invalid.length) parts.push(`ungültig: ${res.invalid.slice(0, 5).join(", ")}${res.invalid.length > 5 ? " …" : ""}`);
    setMsgEl(msg, parts.join(" · "), res.invalid.length ? "error" : "ok");
    await load();
    if (res.added.some(e => e.startsWith("@")) || (list === "blocked" && res.added.length)) pollScanSoon();
    return res;
  }

  q(".add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = await add(splitInput(q(".add-input").value));
    if (res && !res.invalid.length) q(".add-input").value = "";
  });
  q(".filter").addEventListener("input", () => renderList(section));
  q(".bulk-add").addEventListener("click", async () => {
    const res = await add(splitInput(q(".bulk").value));
    if (res && !res.invalid.length) q(".bulk").value = "";
  });
  q(".bulk-export").addEventListener("click", () => {
    q(".bulk").value = state[list].join("\n");
    q(".bulk").select();
  });
}

function renderList(section) {
  const list = section.dataset.list;
  const q = (sel) => section.querySelector(sel);
  const filter = q(".filter").value.trim().toLowerCase();
  const ul = q(".list");
  ul.replaceChildren();
  for (const entry of state[list].filter(e => !filter || e.includes(filter))) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.className = "entry";
    span.textContent = entry;
    const kind = document.createElement("span");
    kind.className = "kind";
    kind.textContent = entry.startsWith("@") ? "ganze Domain" : "";
    span.append(kind);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "remove";
    btn.textContent = list === "blocked" ? "Entsperren" : "Entfernen";
    btn.title = `${entry} von der Liste entfernen`;
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      await send({ type: "vl-remove", list, entries: [entry] });
      setMsgEl(q(".add-msg"), LIST_TEXT[list].removed(entry), "ok");
      await load();
      if (list === "trusted" && entry.startsWith("@")) pollScanSoon();
    });
    li.append(span, btn);
    ul.append(li);
  }
  q(".count").textContent = String(state[list].length);
  q(".empty").hidden = state[list].length > 0;
}

const sections = [...document.querySelectorAll("section[data-list]")];
sections.forEach(setupList);

/* ---------------- Laden & Einstellungen ---------------- */

function renderSettings() {
  const s = state.settings;
  $("set-own").checked = !!s.trustOwnIdentities;
  $("set-banner").checked = !!s.showBanner;
  $("set-links").checked = !!s.guardLinks;
  $("scan-days").value = String(s.scanDays ?? 90);
  $("block-action").value = s.blockAction || "junk";
  $("own-list").textContent = state.identities.length ? "Ihre Adressen: " + state.identities.join(", ") : "";
}

function describeScan(sc) {
  if (!sc) return "";
  const when = sc.at ? new Date(sc.at).toLocaleString("de-DE") : "";
  const disposed = sc.disposed ? `, ${sc.disposed} Mails gesperrter Absender weggeräumt` : "";
  return `Letzte Prüfung ${when}: ${sc.processed} Mails geprüft, ${sc.changed} Änderungen${disposed}${sc.aborted ? " (abgebrochen)" : ""}.`;
}

async function load() {
  state = await send({ type: "vl-get-list" });
  sections.forEach(renderList);
  renderSettings();
  $("welcome").hidden = state.trusted.length > 0 || !!state.lastScan;
  if (!scanTimer) setMsg("scan-msg", describeScan(state.lastScan));
}

for (const [id, key] of [["set-own", "trustOwnIdentities"], ["set-banner", "showBanner"], ["set-links", "guardLinks"]]) {
  $(id).addEventListener("change", async () => {
    await send({ type: "vl-set-settings", settings: { [key]: $(id).checked } });
    if (key === "trustOwnIdentities" && !$(id).checked) pollScanSoon();
  });
}
$("scan-days").addEventListener("change", () =>
  send({ type: "vl-set-settings", settings: { scanDays: Number($("scan-days").value) } }));
$("block-action").addEventListener("change", () =>
  send({ type: "vl-set-settings", settings: { blockAction: $("block-action").value } }));

/* ---------------- Adressbücher ---------------- */

async function loadBooks() {
  const box = $("books");
  box.replaceChildren();
  let books = [];
  try { books = await send({ type: "vl-list-books" }); } catch (e) { /* ignorieren */ }
  if (!books.length) {
    box.textContent = "Keine Adressbücher gefunden.";
    $("import-books").disabled = true;
    return;
  }
  for (const b of books) {
    const label = document.createElement("label");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = b.id;
    cb.checked = !b.remote;
    label.append(cb, document.createTextNode(b.name + (b.remote ? " (Online-Adressbuch)" : "")));
    box.append(label);
  }
}

$("import-books").addEventListener("click", async () => {
  const ids = [...document.querySelectorAll("#books input:checked")].map(cb => cb.value);
  if (!ids.length) { setMsg("import-msg", "Bitte mindestens ein Adressbuch auswählen.", "error"); return; }
  $("import-books").disabled = true;
  setMsg("import-msg", "Importiere …");
  try {
    const res = await send({ type: "vl-import-books", ids });
    const skipped = res.skippedBlocked ? `, ${res.skippedBlocked} gesperrte übersprungen` : "";
    setMsg("import-msg", `${res.found} Adressen gefunden, ${res.added} neu auf die Vertrauensliste gesetzt${skipped}.`, "ok");
  } catch (e) {
    setMsg("import-msg", "Fehler beim Import: " + e.message, "error");
  }
  $("import-books").disabled = false;
  await load();
});

/* ---------------- Ordnerprüfung ---------------- */

function showScan(sc) {
  $("scan-start").disabled = sc.running;
  $("scan-abort").hidden = !sc.running;
  if (sc.running) {
    setMsg("scan-msg", `Prüfe … ${sc.processed} Mails geprüft, ${sc.changed} Änderungen.`);
  } else if (sc.error) {
    setMsg("scan-msg", "Fehler: " + sc.error, "error");
  } else if (sc.finished) {
    const disposed = sc.disposed ? `, ${sc.disposed} Mails gesperrter Absender weggeräumt` : "";
    setMsg("scan-msg", `Fertig: ${sc.processed} Mails geprüft, ${sc.changed} Änderungen${disposed}${sc.abort ? " (abgebrochen)" : ""}.`, "ok");
  }
}

async function pollScan() {
  const sc = await send({ type: "vl-scan-state" });
  showScan(sc);
  if (sc.running) {
    scanTimer = setTimeout(pollScan, 800);
  } else {
    scanTimer = null;
    await load();
  }
}

/** Eine Hintergrundprüfung (z. B. nach Domain-Änderung) beobachten. */
function pollScanSoon() {
  if (!scanTimer) scanTimer = setTimeout(pollScan, 400);
}

$("scan-start").addEventListener("click", async () => {
  const days = Number($("scan-days").value);
  await send({ type: "vl-set-settings", settings: { scanDays: days } });
  showScan(await send({ type: "vl-start-scan", days }));
  pollScanSoon();
});

$("scan-abort").addEventListener("click", () => send({ type: "vl-abort-scan" }));

/* ---------------- Unterstützen ---------------- */

$("donate").addEventListener("click", () => send({ type: "vl-open-donate" }));
$("project").addEventListener("click", () => send({ type: "vl-open-project" }));

load().then(loadBooks).then(async () => {
  const sc = await send({ type: "vl-scan-state" });
  if (sc.running) pollScan();
});

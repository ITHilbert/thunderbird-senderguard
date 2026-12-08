"use strict";

const $ = (id) => document.getElementById(id);
const send = (msg) => messenger.runtime.sendMessage(msg);

let state = { trusted: [], settings: {}, identities: [] };

function setMsg(id, text, kind) {
  const p = $(id);
  p.textContent = text || "";
  p.className = "msg" + (kind ? " " + kind : "");
}

function splitInput(text) {
  return String(text).split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
}

function renderList() {
  const filter = $("filter").value.trim().toLowerCase();
  const list = $("list");
  list.replaceChildren();
  const items = state.trusted.filter(e => !filter || e.includes(filter));
  for (const entry of items) {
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
    btn.textContent = "Entfernen";
    btn.title = `${entry} von der Liste entfernen`;
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      await send({ type: "vl-remove", entries: [entry] });
      setMsg("add-msg", `„${entry}“ entfernt – Mails dieses Absenders werden wieder rot markiert.`, "ok");
      await load();
      if (entry.startsWith("@") && !scanTimer) pollScan(); // Domain: Ordnerprüfung läuft
    });
    li.append(span, btn);
    list.append(li);
  }
  $("count").textContent = String(state.trusted.length);
  $("empty").hidden = state.trusted.length > 0;
}

function renderSettings() {
  const s = state.settings;
  $("set-own").checked = !!s.trustOwnIdentities;
  $("set-banner").checked = !!s.showBanner;
  $("set-links").checked = !!s.guardLinks;
  $("scan-days").value = String(s.scanDays ?? 90);
  $("own-list").textContent = state.identities.length ? "Ihre Adressen: " + state.identities.join(", ") : "";
}

function describeScan(sc) {
  if (!sc) return "";
  const when = sc.at ? new Date(sc.at).toLocaleString("de-DE") : "";
  return `Letzte Prüfung ${when}: ${sc.processed} Mails geprüft, ${sc.changed} Markierungen geändert${sc.aborted ? " (abgebrochen)" : ""}.`;
}

async function load() {
  state = await send({ type: "vl-get-list" });
  renderList();
  renderSettings();
  $("welcome").hidden = state.trusted.length > 0 || !!state.lastScan;
  if (!scanTimer) setMsg("scan-msg", describeScan(state.lastScan));
}

async function addEntries(entries, msgId) {
  if (!entries.length) return;
  const res = await send({ type: "vl-add", entries });
  const parts = [];
  if (res.added.length) parts.push(`${res.added.length} hinzugefügt`);
  const dupes = entries.length - res.added.length - res.invalid.length;
  if (dupes > 0) parts.push(`${dupes} war(en) schon auf der Liste`);
  if (res.invalid.length) parts.push(`ungültig: ${res.invalid.slice(0, 5).join(", ")}${res.invalid.length > 5 ? " …" : ""}`);
  setMsg(msgId, parts.join(" · "), res.invalid.length ? "error" : "ok");
  await load();
  return res;
}

$("add-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const entries = splitInput($("add-input").value);
  if (!entries.length) return;
  const res = await addEntries(entries, "add-msg");
  if (res && !res.invalid.length) $("add-input").value = "";
});

$("filter").addEventListener("input", renderList);

$("bulk-add").addEventListener("click", async () => {
  const res = await addEntries(splitInput($("bulk").value), "add-msg");
  if (res && !res.invalid.length) $("bulk").value = "";
});

$("bulk-export").addEventListener("click", () => {
  $("bulk").value = state.trusted.join("\n");
  $("bulk").select();
});

/* Adressbücher */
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
    setMsg("import-msg", `${res.found} Adressen gefunden, ${res.added} neu auf die Liste gesetzt.`, "ok");
  } catch (e) {
    setMsg("import-msg", "Fehler beim Import: " + e.message, "error");
  }
  $("import-books").disabled = false;
  await load();
});

/* Prüfung */
let scanTimer = null;

function showScan(sc) {
  $("scan-start").disabled = sc.running;
  $("scan-abort").hidden = !sc.running;
  if (sc.running) {
    setMsg("scan-msg", `Prüfe … ${sc.processed} Mails geprüft, ${sc.changed} Markierungen geändert.`);
  } else if (sc.error) {
    setMsg("scan-msg", "Fehler: " + sc.error, "error");
  } else if (sc.finished) {
    setMsg("scan-msg", `Fertig: ${sc.processed} Mails geprüft, ${sc.changed} Markierungen geändert${sc.abort ? " (abgebrochen)" : ""}.`, "ok");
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

$("scan-start").addEventListener("click", async () => {
  const days = Number($("scan-days").value);
  await send({ type: "vl-set-settings", settings: { scanDays: days } });
  const sc = await send({ type: "vl-start-scan", days });
  showScan(sc);
  if (!scanTimer) scanTimer = setTimeout(pollScan, 500);
});

$("scan-abort").addEventListener("click", () => send({ type: "vl-abort-scan" }));

/* Einstellungen */
for (const [id, key] of [["set-own", "trustOwnIdentities"], ["set-banner", "showBanner"], ["set-links", "guardLinks"]]) {
  $(id).addEventListener("change", async () => {
    await send({ type: "vl-set-settings", settings: { [key]: $(id).checked } });
    if (key === "trustOwnIdentities" && !$(id).checked) pollScan();
  });
}

$("donate").addEventListener("click", () => send({ type: "vl-open-donate" }));
$("project").addEventListener("click", () => send({ type: "vl-open-project" }));

$("scan-days").addEventListener("change", () =>
  send({ type: "vl-set-settings", settings: { scanDays: Number($("scan-days").value) } }));

load().then(loadBooks).then(async () => {
  const sc = await send({ type: "vl-scan-state" });
  if (sc.running) pollScan();
});

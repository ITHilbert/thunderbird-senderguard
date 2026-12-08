"use strict";

const content = document.getElementById("content");
let tabId = null;

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function addressNode(address) {
  const at = address.lastIndexOf("@");
  if (at < 0) return el("div", { class: "addr" }, address || "(keine Adresse)");
  return el("div", { class: "addr" }, address.slice(0, at + 1), el("b", {}, address.slice(at + 1)));
}

async function act(message) {
  content.replaceChildren(el("p", { class: "muted" }, "Speichere …"));
  await messenger.runtime.sendMessage(message);
  await load();
}

async function load() {
  if (tabId === null) {
    const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
    tabId = tab ? tab.id : -1;
  }
  const s = await messenger.runtime.sendMessage({ type: "vl-tab-status", tabId });
  content.replaceChildren();

  if (!s || !s.found) {
    content.append(el("p", { class: "muted" }, "Bitte genau eine Nachricht öffnen."));
    return;
  }

  const safe = s.trusted && !s.authWarning;
  let statusText;
  if (!s.trusted) statusText = "⚠ Nicht vertrauenswürdig";
  else if (s.authWarning) statusText = "⚠ Auf der Liste – aber evtl. gefälscht";
  else statusText = "✓ Vertrauenswürdig";

  content.append(
    el("div", { class: "status " + (safe ? "ok" : "bad") }, statusText),
    s.name && el("div", { class: "name" }, s.name),
    addressNode(s.address)
  );
  if (s.nameWarning) content.append(el("div", { class: "warn" }, s.nameWarning));
  if (s.authWarning) content.append(el("div", { class: "warn" }, s.authWarning));

  if (!s.address) return;

  if (!s.trusted) {
    content.append(
      el("button", { type: "button", onclick: () => act({ type: "vl-add", entries: [s.address] }) },
        "Diese Adresse vertrauen"),
      el("button", { type: "button", class: "secondary", onclick: () => act({ type: "vl-add", entries: ["@" + s.domain] }) },
        `Allen Adressen von @${s.domain} vertrauen`)
    );
  } else if (s.reason === "identity") {
    content.append(el("p", { class: "muted" }, "Das ist eine Ihrer eigenen Adressen. Sie wird automatisch vertraut (abschaltbar in den Einstellungen)."));
  } else {
    content.append(
      el("p", { class: "muted" }, `Vertraut über den Eintrag „${s.entry}“.`),
      el("button", { type: "button", class: "remove", onclick: () => act({ type: "vl-remove", entries: [s.entry] }) },
        `„${s.entry}“ von der Liste entfernen`)
    );
  }
}

document.getElementById("manage").addEventListener("click", () => {
  messenger.runtime.openOptionsPage();
  window.close();
});

document.getElementById("donate").addEventListener("click", () => {
  messenger.runtime.sendMessage({ type: "vl-open-donate" });
  window.close();
});

load().catch(e => {
  content.replaceChildren(el("p", { class: "muted" }, "Fehler: " + e.message));
});

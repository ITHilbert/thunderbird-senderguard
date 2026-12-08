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
  let statusClass;
  if (s.blocked) { statusText = "⛔ Gesperrt"; statusClass = "blocked"; }
  else if (!s.trusted) { statusText = "⚠ Nicht vertrauenswürdig"; statusClass = "bad"; }
  else if (s.authWarning) { statusText = "⚠ Auf der Liste – aber evtl. gefälscht"; statusClass = "bad"; }
  else { statusText = "✓ Vertrauenswürdig"; statusClass = "ok"; }

  content.append(
    el("div", { class: "status " + statusClass }, statusText),
    s.name && el("div", { class: "name" }, s.name),
    addressNode(s.address)
  );
  if (s.nameWarning) content.append(el("div", { class: "warn" }, s.nameWarning));
  if (s.authWarning) content.append(el("div", { class: "warn" }, s.authWarning));

  if (!s.address) return;

  const target = (s.settings && s.settings.blockAction === "trash") ? "Papierkorb" : "Spam";
  const trustBtn = (label, entry, cls) =>
    el("button", { type: "button", class: cls || "", onclick: () => act({ type: "vl-add", list: "trusted", entries: [entry] }) }, label);
  const blockBtn = (label, entry, cls) =>
    el("button", { type: "button", class: cls || "block", title: `Mails kommen in den ${target}`, onclick: () => act({ type: "vl-add", list: "blocked", entries: [entry] }) }, label);

  if (s.blocked) {
    content.append(
      el("p", { class: "muted" }, `Gesperrt über den Eintrag „${s.entry}“. Neue Mails landen im ${target}.`),
      el("button", { type: "button", class: "remove", onclick: () => act({ type: "vl-remove", list: "blocked", entries: [s.entry] }) },
        `„${s.entry}“ entsperren`),
      trustBtn("Stattdessen vertrauen", s.address, "secondary")
    );
  } else if (!s.trusted) {
    content.append(
      trustBtn("Diese Adresse vertrauen", s.address),
      trustBtn(`Allen Adressen von @${s.domain} vertrauen`, "@" + s.domain, "secondary"),
      el("div", { class: "divider" }),
      blockBtn(`⛔ Diese Adresse sperren (${target})`, s.address),
      blockBtn(`Ganze Domain @${s.domain} sperren`, "@" + s.domain, "block-secondary")
    );
  } else if (s.reason === "identity") {
    content.append(el("p", { class: "muted" }, "Das ist eine Ihrer eigenen Adressen. Sie wird automatisch vertraut (abschaltbar in den Einstellungen)."));
  } else {
    content.append(
      el("p", { class: "muted" }, `Vertraut über den Eintrag „${s.entry}“.`),
      el("button", { type: "button", class: "remove", onclick: () => act({ type: "vl-remove", list: "trusted", entries: [s.entry] }) },
        `„${s.entry}“ von der Liste entfernen`),
      blockBtn(`⛔ Diese Adresse sperren (${target})`, s.address, "block-secondary")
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

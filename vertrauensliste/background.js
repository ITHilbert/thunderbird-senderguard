/* Absender-Vertrauensliste – Hintergrundlogik (Manifest V3, Event-Page) */
"use strict";

const TAG_KEY = "vl_untrusted";
const TAG_NAME = "Nicht vertrauenswürdig";
const TAG_COLOR = "#D70022";
const SCRIPT_ID = "vl-banner";
const DONATE_URL = "https://paypal.me/JoergHilbert";
const PROJECT_URL = "https://github.com/ITHilbert/thunderbird-vertrauensliste";
// Ordner, deren Mails von einem selbst stammen – werden nie markiert.
const SKIP_FOLDER_USES = ["sent", "drafts", "templates", "outbox"];

const DEFAULT_SETTINGS = {
  trustOwnIdentities: true,
  showBanner: true,
  guardLinks: true,
  scanDays: 90
};

/* ------------------------------------------------------------------ */
/* Einträge & Adressen                                                 */
/* ------------------------------------------------------------------ */

/** Normalisiert eine Benutzereingabe zu "name@domain.tld" oder "@domain.tld". */
function normalizeEntry(input) {
  if (typeof input !== "string") return null;
  let s = input.trim().toLowerCase();
  const bracket = s.match(/<([^<>]+)>\s*$/);
  if (bracket) s = bracket[1].trim();
  s = s.replace(/^mailto:/, "");
  if (s.startsWith("*@")) s = s.slice(1);
  if (/^@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(s)) return s;
  if (/^[^\s@<>"',;]+@[^\s@<>"',;]+$/.test(s)) return s;
  return null;
}

/** Holt die echte Absenderadresse aus dem From-Header (nicht den Anzeigenamen!). */
function extractAddress(author) {
  if (!author) return "";
  const m = String(author).match(/<([^<>]*)>\s*$/);
  const addr = (m ? m[1] : String(author)).trim().toLowerCase().replace(/^mailto:/, "");
  return /^[^\s@]+@[^\s@]+$/.test(addr) ? addr : "";
}

function extractName(author) {
  if (!author) return "";
  return String(author).replace(/<[^<>]*>\s*$/, "").trim().replace(/^"(.*)"$/, "$1").trim();
}

function domainOf(addr) {
  const i = addr.lastIndexOf("@");
  return i >= 0 ? addr.slice(i + 1) : "";
}

/** Prüft, ob der Anzeigename eine andere E-Mail-Adresse vortäuscht. */
function nameSpoofWarning(name, address) {
  const found = (name || "").toLowerCase().match(/[^\s"'<>()@,;:]+@[^\s"'<>()@,;:]+\.[a-z]{2,}/g);
  if (!found) return null;
  const other = found.find(a => a !== address);
  return other
    ? `Der Anzeigename enthält die Adresse „${other}“, die Mail kommt aber von „${address}“.`
    : null;
}

/* ------------------------------------------------------------------ */
/* Speicher                                                            */
/* ------------------------------------------------------------------ */

async function loadState() {
  const data = await messenger.storage.local.get({ trusted: [], settings: {} });
  return {
    trusted: Array.isArray(data.trusted) ? data.trusted : [],
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) }
  };
}

async function saveTrusted(list) {
  const unique = [...new Set(list)].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  await messenger.storage.local.set({ trusted: unique });
  return unique;
}

function sortKey(entry) {
  return entry.startsWith("@") ? entry.slice(1) : domainOf(entry) + " " + entry;
}

async function getIdentityAddresses() {
  const result = new Set();
  try {
    const accounts = await messenger.accounts.list(false);
    for (const acc of accounts) {
      for (const id of acc.identities || []) {
        if (id.email) result.add(id.email.trim().toLowerCase());
      }
    }
  } catch (e) {
    console.warn("Vertrauensliste: Identitäten nicht lesbar", e);
  }
  return result;
}

/** Baut den Kontext für Vertrauensprüfungen (einmal pro Vorgang). */
async function getTrustContext() {
  const { trusted, settings } = await loadState();
  const identities = settings.trustOwnIdentities ? await getIdentityAddresses() : new Set();
  return { entries: new Set(trusted), identities, settings };
}

function checkTrust(address, ctx) {
  if (!address) return { trusted: false, reason: null, entry: null };
  if (ctx.entries.has(address)) return { trusted: true, reason: "address", entry: address };
  const dom = "@" + domainOf(address);
  if (ctx.entries.has(dom)) return { trusted: true, reason: "domain", entry: dom };
  if (ctx.identities.has(address)) return { trusted: true, reason: "identity", entry: null };
  return { trusted: false, reason: null, entry: null };
}

/* ------------------------------------------------------------------ */
/* Schlagwort (rote Färbung in der Nachrichtenliste)                   */
/* ------------------------------------------------------------------ */

async function ensureTag() {
  try {
    const tags = await messenger.messages.tags.list();
    const existing = tags.find(t => t.key === TAG_KEY);
    if (!existing) {
      await messenger.messages.tags.create(TAG_KEY, TAG_NAME, TAG_COLOR);
    }
  } catch (e) {
    console.warn("Vertrauensliste: Schlagwort konnte nicht angelegt werden", e);
  }
}

function isSkippedFolder(folder) {
  const uses = (folder && folder.specialUse) || [];
  return uses.some(u => SKIP_FOLDER_USES.includes(u));
}

/** Setzt oder entfernt das rote Schlagwort. Gibt true zurück, wenn etwas geändert wurde. */
async function evaluateMessage(msg, ctx) {
  if (!msg || msg.external || !msg.folder || isSkippedFolder(msg.folder)) return false;
  const { trusted } = checkTrust(extractAddress(msg.author), ctx);
  const tags = msg.tags || [];
  const has = tags.includes(TAG_KEY);
  try {
    if (!trusted && !has) {
      await messenger.messages.update(msg.id, { tags: [...tags, TAG_KEY] });
      return true;
    }
    if (trusted && has) {
      await messenger.messages.update(msg.id, { tags: tags.filter(t => t !== TAG_KEY) });
      return true;
    }
  } catch (e) {
    console.warn("Vertrauensliste: Nachricht nicht aktualisierbar", msg.id, e);
  }
  return false;
}

/** Iteriert über eine (ggf. seitenweise gelieferte) MessageList. */
async function* iterateList(firstPage, shouldAbort) {
  let page = await firstPage;
  while (page) {
    for (const m of page.messages) yield m;
    if (!page.id) return;
    if (shouldAbort && shouldAbort()) {
      try { await messenger.messages.abortList(page.id); } catch (e) { /* egal */ }
      return;
    }
    page = await messenger.messages.continueList(page.id);
  }
}

/* ------------------------------------------------------------------ */
/* Ordner prüfen                                                       */
/* ------------------------------------------------------------------ */

const scanState = { running: false, abort: false, processed: 0, changed: 0, days: null, finished: null, error: null };

async function runScan(days) {
  if (scanState.running) return scanState;
  Object.assign(scanState, { running: true, abort: false, processed: 0, changed: 0, days, finished: null, error: null });
  try {
    await ensureTag();
    const ctx = await getTrustContext();
    const query = { messagesPerPage: 250 };
    if (days && days > 0) query.fromDate = new Date(Date.now() - days * 86400000);
    for await (const msg of iterateList(messenger.messages.query(query), () => scanState.abort)) {
      if (scanState.abort) break;
      scanState.processed++;
      if (await evaluateMessage(msg, ctx)) scanState.changed++;
    }
  } catch (e) {
    scanState.error = String(e && e.message || e);
    console.error("Vertrauensliste: Prüfung fehlgeschlagen", e);
  } finally {
    scanState.running = false;
    scanState.finished = Date.now();
    await messenger.storage.local.set({
      lastScan: { at: scanState.finished, days, processed: scanState.processed, changed: scanState.changed, aborted: scanState.abort }
    });
  }
  return scanState;
}

/** Nach dem Hinzufügen: nur bereits rot markierte Mails neu bewerten (schnell). */
async function reevaluateTagged() {
  const ctx = await getTrustContext();
  const query = { tags: { mode: "any", tags: { [TAG_KEY]: true } }, messagesPerPage: 250 };
  for await (const msg of iterateList(messenger.messages.query(query))) {
    await evaluateMessage(msg, ctx);
  }
}

/** Nach dem Entfernen: betroffene Mails wieder rot markieren. */
async function reevaluateRemoved(entries) {
  await ensureTag();
  const needsFullScan = entries.some(e => e.startsWith("@"));
  if (needsFullScan) {
    const { settings } = await loadState();
    runScan(settings.scanDays); // läuft im Hintergrund weiter
    return;
  }
  const ctx = await getTrustContext();
  for (const addr of entries) {
    try {
      for await (const msg of iterateList(messenger.messages.query({ author: addr, messagesPerPage: 250 }))) {
        if (extractAddress(msg.author) === addr) await evaluateMessage(msg, ctx);
      }
    } catch (e) {
      console.warn("Vertrauensliste: Suche nach", addr, "fehlgeschlagen", e);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Liste ändern                                                        */
/* ------------------------------------------------------------------ */

async function addEntries(rawEntries) {
  const { trusted } = await loadState();
  const valid = [];
  const invalid = [];
  for (const raw of rawEntries) {
    const n = normalizeEntry(raw);
    if (n) valid.push(n); else if (String(raw).trim()) invalid.push(String(raw).trim());
  }
  const added = valid.filter(v => !trusted.includes(v));
  if (added.length) {
    await saveTrusted([...trusted, ...added]);
    afterChange(() => reevaluateTagged());
  }
  return { added, invalid };
}

async function removeEntries(entries) {
  const { trusted } = await loadState();
  const removed = trusted.filter(t => entries.includes(t));
  if (removed.length) {
    await saveTrusted(trusted.filter(t => !removed.includes(t)));
    afterChange(() => reevaluateRemoved(removed));
  }
  return { removed };
}

/** Entfernt alle Einträge, durch die eine Adresse vertraut wird (Adresse und Domain). */
async function removeSenders(addresses) {
  const entries = [];
  for (const a of addresses) entries.push(a, "@" + domainOf(a));
  return removeEntries(entries);
}

async function setSettings(partial) {
  const { settings } = await loadState();
  const next = { ...settings, ...partial };
  await messenger.storage.local.set({ settings: next });
  if ("trustOwnIdentities" in partial && partial.trustOwnIdentities !== settings.trustOwnIdentities) {
    afterChange(() => partial.trustOwnIdentities ? reevaluateTagged() : runScan(next.scanDays));
  } else {
    afterChange(null);
  }
  return next;
}

/** Aktualisiert Anzeige (Banner, Badge) sofort und markiert Mails im Hintergrund neu. */
function afterChange(retag) {
  refreshDisplayedTabs();
  if (retag) {
    Promise.resolve().then(retag).then(refreshDisplayedTabs).catch(e => console.warn("Vertrauensliste:", e));
  }
}

/* ------------------------------------------------------------------ */
/* Angezeigte Nachricht                                                */
/* ------------------------------------------------------------------ */

async function checkAuthentication(messageId) {
  let headers = null;
  try {
    if (typeof messenger.messages.getHeaders === "function") {
      headers = await messenger.messages.getHeaders(messageId);
    } else {
      const full = await messenger.messages.getFull(messageId);
      headers = full && full.headers;
    }
  } catch (e) {
    return null;
  }
  if (!headers) return null;
  const key = Object.keys(headers).find(k => k.toLowerCase() === "authentication-results");
  if (!key) return null;
  const values = Array.isArray(headers[key]) ? headers[key] : [headers[key]];
  const first = String(values[0] || "").toLowerCase();
  if (/\bdmarc\s*=\s*fail/.test(first)) {
    return "Die DMARC-Echtheitsprüfung ist fehlgeschlagen – die Absenderadresse ist vermutlich gefälscht.";
  }
  if (/\bspf\s*=\s*(fail|softfail)/.test(first) && !/\bdkim\s*=\s*pass/.test(first)) {
    return "Die SPF-Prüfung ist fehlgeschlagen – die Mail wurde nicht vom Server des Absenders verschickt.";
  }
  return null;
}

async function getDisplayedMessage(tabId) {
  try {
    const list = await messenger.messageDisplay.getDisplayedMessages(tabId);
    const msgs = (list && list.messages) || [];
    return msgs.length === 1 ? msgs[0] : null;
  } catch (e) {
    return null;
  }
}

async function statusForMessage(msg, ctx) {
  ctx = ctx || await getTrustContext();
  const address = extractAddress(msg.author);
  const name = extractName(msg.author);
  const trust = checkTrust(address, ctx);
  const ownFolder = !!(msg.folder && isSkippedFolder(msg.folder));
  evaluateMessage(msg, ctx); // Markierung nebenbei korrigieren
  return {
    found: true,
    messageId: msg.id,
    address,
    name,
    domain: domainOf(address),
    trusted: trust.trusted,
    reason: trust.reason,
    entry: trust.entry,
    ownFolder,
    authWarning: await checkAuthentication(msg.id),
    nameWarning: trust.trusted ? null : nameSpoofWarning(name, address),
    settings: ctx.settings
  };
}

async function statusForTab(tabId) {
  const msg = await getDisplayedMessage(tabId);
  if (!msg) return { found: false };
  return statusForMessage(msg);
}

async function updateBadge(tabId, status) {
  try {
    if (!status || !status.found) {
      await messenger.messageDisplayAction.setBadgeText({ tabId, text: "" });
      return;
    }
    const safe = status.trusted && !status.authWarning;
    await messenger.messageDisplayAction.setBadgeText({ tabId, text: safe ? "" : "!" });
    await messenger.messageDisplayAction.setBadgeBackgroundColor({ tabId, color: safe ? "#1a7f37" : "#D70022" });
    await messenger.messageDisplayAction.setTitle({
      tabId,
      title: safe
        ? `Vertrauenswürdig: ${status.address}`
        : `Achtung – nicht vertrauenswürdig: ${status.address || "unbekannter Absender"}`
    });
  } catch (e) { /* Tab ohne Button */ }
}

async function refreshDisplayedTabs() {
  let tabs = [];
  try { tabs = await messenger.tabs.query({}); } catch (e) { return; }
  const ctx = await getTrustContext();
  for (const tab of tabs) {
    const msg = await getDisplayedMessage(tab.id);
    if (!msg) continue;
    const status = await statusForMessage(msg, ctx);
    await updateBadge(tab.id, status);
    try { await messenger.tabs.sendMessage(tab.id, { type: "vl-status", status }); } catch (e) { /* kein Banner */ }
  }
}

/* ------------------------------------------------------------------ */
/* Adressbuch-Import                                                   */
/* ------------------------------------------------------------------ */

function emailsFromVCard(vCard) {
  const unfolded = String(vCard || "").replace(/\r?\n[ \t]/g, "");
  const out = [];
  const re = /^(?:[^\n:]*\.)?EMAIL[^\n:]*:(.+)$/gim;
  let m;
  while ((m = re.exec(unfolded))) out.push(m[1].trim());
  return out;
}

async function listAddressBooks() {
  const books = await messenger.addressBooks.list(false);
  return books.map(b => ({ id: b.id, name: b.name, remote: !!b.remote, readOnly: !!b.readOnly }));
}

async function importAddressBooks(ids) {
  const emails = [];
  for (const id of ids) {
    try {
      const contacts = await messenger.addressBooks.contacts.list(id);
      for (const c of contacts) emails.push(...emailsFromVCard(c.vCard));
    } catch (e) {
      console.warn("Vertrauensliste: Adressbuch nicht lesbar", id, e);
    }
  }
  const res = await addEntries(emails);
  return { found: emails.length, added: res.added.length };
}

/* ------------------------------------------------------------------ */
/* Kontextmenü (Rechtsklick in der Nachrichtenliste)                   */
/* ------------------------------------------------------------------ */

const MENU = {
  root: "vl-root",
  addAddress: "vl-add-address",
  addDomain: "vl-add-domain",
  remove: "vl-remove",
  sep: "vl-sep",
  options: "vl-options"
};

async function createMenus() {
  await messenger.menus.removeAll();
  const ctx = ["message_list"];
  messenger.menus.create({ id: MENU.root, title: "Vertrauensliste", contexts: ctx, icons: { 32: "icons/shield.svg" } });
  messenger.menus.create({ id: MENU.addAddress, parentId: MENU.root, title: "Absender vertrauen", contexts: ctx });
  messenger.menus.create({ id: MENU.addDomain, parentId: MENU.root, title: "Ganze Domain des Absenders vertrauen", contexts: ctx });
  messenger.menus.create({ id: MENU.remove, parentId: MENU.root, title: "Von der Vertrauensliste entfernen", contexts: ctx });
  messenger.menus.create({ id: MENU.sep, parentId: MENU.root, type: "separator", contexts: ctx });
  messenger.menus.create({ id: MENU.options, parentId: MENU.root, title: "Vertrauensliste verwalten …", contexts: ctx });
}

async function sendersOf(selectedMessages, limit = Infinity) {
  const set = new Set();
  if (!selectedMessages) return [];
  for await (const msg of iterateList(Promise.resolve(selectedMessages))) {
    const a = extractAddress(msg.author);
    if (a) set.add(a);
    if (set.size >= limit) break;
  }
  return [...set];
}

function shorten(s, n = 40) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

messenger.menus.onShown.addListener(async (info) => {
  if (!info.contexts || !info.contexts.includes("message_list")) return;
  const firstPage = info.selectedMessages ? { id: null, messages: info.selectedMessages.messages } : null;
  const senders = await sendersOf(firstPage, 50);
  const ctx = await getTrustContext();
  const untrusted = senders.filter(a => !checkTrust(a, ctx).trusted);
  const removable = senders.map(a => checkTrust(a, ctx)).filter(t => t.entry).map(t => t.entry);
  const domains = [...new Set(untrusted.map(a => "@" + domainOf(a)))];
  const one = senders.length === 1 ? senders[0] : null;

  await messenger.menus.update(MENU.addAddress, {
    enabled: untrusted.length > 0,
    title: one ? `„${shorten(one)}“ vertrauen` : `Absender vertrauen (${untrusted.length})`
  });
  await messenger.menus.update(MENU.addDomain, {
    enabled: domains.length > 0,
    title: domains.length === 1 ? `Ganze Domain „${shorten(domains[0])}“ vertrauen` : `Domains der Absender vertrauen (${domains.length})`
  });
  const removeSet = [...new Set(removable)];
  await messenger.menus.update(MENU.remove, {
    enabled: removeSet.length > 0,
    title: removeSet.length === 1 ? `„${shorten(removeSet[0])}“ von der Liste entfernen` : "Von der Vertrauensliste entfernen"
  });
  messenger.menus.refresh();
});

messenger.menus.onClicked.addListener(async (info) => {
  if (info.menuItemId === MENU.options) {
    messenger.runtime.openOptionsPage();
    return;
  }
  const senders = await sendersOf(info.selectedMessages);
  if (!senders.length) return;
  if (info.menuItemId === MENU.addAddress) await addEntries(senders);
  else if (info.menuItemId === MENU.addDomain) await addEntries(senders.map(a => "@" + domainOf(a)));
  else if (info.menuItemId === MENU.remove) await removeSenders(senders);
});

/* ------------------------------------------------------------------ */
/* Ereignisse                                                          */
/* ------------------------------------------------------------------ */

messenger.messages.onNewMailReceived.addListener(async (folder, messages) => {
  const ctx = await getTrustContext();
  for await (const msg of iterateList(Promise.resolve(messages))) {
    await evaluateMessage(msg, ctx);
  }
}, true);

messenger.messageDisplay.onMessagesDisplayed.addListener(async (tab, displayed) => {
  const msgs = (displayed && displayed.messages) || [];
  if (msgs.length !== 1) {
    await updateBadge(tab.id, null);
    return;
  }
  await updateBadge(tab.id, await statusForMessage(msgs[0]));
});

messenger.runtime.onMessage.addListener((request, sender) => {
  if (!request || typeof request.type !== "string") return undefined;
  const fromBanner = sender && sender.tab && typeof sender.tab.id === "number";
  switch (request.type) {
    case "vl-banner-status":
      return fromBanner ? statusForTab(sender.tab.id) : Promise.resolve({ found: false });
    case "vl-tab-status":
      return statusForTab(request.tabId);
    case "vl-add":
      return addEntries(request.entries || []);
    case "vl-remove":
      return removeEntries(request.entries || []);
    case "vl-remove-sender":
      return removeSenders([request.address]);
    case "vl-get-list":
      return (async () => {
        const state = await loadState();
        const lastScan = (await messenger.storage.local.get({ lastScan: null })).lastScan;
        return { ...state, identities: [...await getIdentityAddresses()], lastScan };
      })();
    case "vl-set-settings":
      return setSettings(request.settings || {});
    case "vl-start-scan":
      runScan(request.days);
      return Promise.resolve({ ...scanState, running: true });
    case "vl-abort-scan":
      scanState.abort = true;
      return Promise.resolve({ ...scanState });
    case "vl-scan-state":
      return Promise.resolve({ ...scanState });
    case "vl-list-books":
      return listAddressBooks();
    case "vl-import-books":
      return importAddressBooks(request.ids || []);
    case "vl-open-link": {
      const url = String(request.url || "");
      if (fromBanner && /^https?:\/\//i.test(url)) return messenger.windows.openDefaultBrowser(url);
      return Promise.resolve(false);
    }
    case "vl-open-options":
      return messenger.runtime.openOptionsPage();
    case "vl-open-donate":
      return messenger.windows.openDefaultBrowser(DONATE_URL);
    case "vl-open-project":
      return messenger.windows.openDefaultBrowser(PROJECT_URL);
    default:
      return undefined;
  }
});

async function ensureBannerScript() {
  try {
    const existing = await messenger.scripting.messageDisplay.getRegisteredScripts({ ids: [SCRIPT_ID] });
    if (existing && existing.length) return;
    await messenger.scripting.messageDisplay.registerScripts([{
      id: SCRIPT_ID,
      js: ["content/banner.js"],
      css: ["content/banner.css"],
      runAt: "document_end"
    }]);
  } catch (e) {
    console.warn("Vertrauensliste: Banner-Skript nicht registrierbar", e);
  }
}

messenger.runtime.onInstalled.addListener(async ({ reason }) => {
  await ensureTag();
  await createMenus();
  if (reason === "install") messenger.runtime.openOptionsPage();
});

messenger.runtime.onStartup.addListener(async () => {
  await ensureTag();
  await createMenus();
});

// Bei jedem Aufwachen der Event-Page sicherstellen, dass das Banner-Skript registriert ist.
ensureBannerScript();

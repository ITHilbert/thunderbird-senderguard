/* SenderGuard – Hintergrundlogik (Manifest V3, Event-Page)
 *
 * Jeder Absender hat genau einen Status:
 *   trusted  – steht auf der Vertrauensliste (oder ist eine eigene Adresse)
 *   blocked  – steht auf der Sperrliste → Mail wird in Spam oder Papierkorb verschoben
 *   unknown  – weder noch → Mail wird rot markiert
 */
"use strict";

const TAG_KEY = "vl_untrusted";
const TAG_NAME = "Nicht vertrauenswürdig";
const TAG_COLOR = "#D70022";
const SCRIPT_ID = "vl-banner";
const DONATE_URL = "https://paypal.me/JoergHilbert";
const PROJECT_URL = "https://github.com/ITHilbert/thunderbird-senderguard";
// Ordner, deren Mails von einem selbst stammen – werden nie markiert oder verschoben.
const SKIP_FOLDER_USES = ["sent", "drafts", "templates", "outbox"];
// Ordner, aus denen gesperrte Mails nicht mehr weggeräumt werden müssen.
const DISPOSED_FOLDER_USES = ["junk", "trash"];
const LISTS = ["trusted", "blocked"];

const DEFAULT_SETTINGS = {
  trustOwnIdentities: true,
  showBanner: true,
  guardLinks: true,
  scanDays: 90,
  blockAction: "junk" // "junk" = in Spam verschieben, "trash" = in den Papierkorb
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
  const data = await messenger.storage.local.get({ trusted: [], blocked: [], settings: {} });
  return {
    trusted: Array.isArray(data.trusted) ? data.trusted : [],
    blocked: Array.isArray(data.blocked) ? data.blocked : [],
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) }
  };
}

function sortKey(entry) {
  return entry.startsWith("@") ? entry.slice(1) : domainOf(entry) + " " + entry;
}

function sortedUnique(list) {
  return [...new Set(list)].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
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
    console.warn("SenderGuard: Identitäten nicht lesbar", e);
  }
  return result;
}

/** Baut den Kontext für Prüfungen (einmal pro Vorgang). */
async function getContext() {
  const { trusted, blocked, settings } = await loadState();
  const identities = settings.trustOwnIdentities ? await getIdentityAddresses() : new Set();
  return { trusted: new Set(trusted), blocked: new Set(blocked), identities, settings };
}

/**
 * Ermittelt den Status eines Absenders.
 * Reihenfolge: genaue Adresse vor Domain, Sperre vor Vertrauen.
 * So kann man z. B. @firma.de vertrauen, aber vertrieb@firma.de sperren.
 */
function classify(address, ctx) {
  const none = { status: "unknown", reason: null, entry: null };
  if (!address) return none;
  const dom = "@" + domainOf(address);
  if (ctx.blocked.has(address)) return { status: "blocked", reason: "address", entry: address };
  if (ctx.trusted.has(address)) return { status: "trusted", reason: "address", entry: address };
  if (ctx.identities.has(address)) return { status: "trusted", reason: "identity", entry: null };
  if (ctx.blocked.has(dom)) return { status: "blocked", reason: "domain", entry: dom };
  if (ctx.trusted.has(dom)) return { status: "trusted", reason: "domain", entry: dom };
  return none;
}

/* ------------------------------------------------------------------ */
/* Schlagwort & Ordner                                                 */
/* ------------------------------------------------------------------ */

async function ensureTag() {
  try {
    const tags = await messenger.messages.tags.list();
    if (!tags.find(t => t.key === TAG_KEY)) {
      await messenger.messages.tags.create(TAG_KEY, TAG_NAME, TAG_COLOR);
    }
  } catch (e) {
    console.warn("SenderGuard: Schlagwort konnte nicht angelegt werden", e);
  }
}

function folderHasUse(folder, uses) {
  const own = (folder && folder.specialUse) || [];
  return own.some(u => uses.includes(u));
}

function isSkippedFolder(folder) {
  return folderHasUse(folder, SKIP_FOLDER_USES);
}

/** Sucht den Spam-Ordner eines Kontos. */
async function findJunkFolder(accountId, cache) {
  if (cache.has(accountId)) return cache.get(accountId);
  let found = null;
  try {
    if (messenger.folders && typeof messenger.folders.query === "function") {
      const res = await messenger.folders.query({ accountId, specialUse: ["junk"] });
      if (res && res.length) found = res[0];
    }
  } catch (e) { /* Fallback unten */ }
  if (!found) {
    try {
      const acc = await messenger.accounts.get(accountId, true);
      const stack = acc && acc.rootFolder ? [acc.rootFolder] : [];
      while (stack.length && !found) {
        const f = stack.pop();
        if (folderHasUse(f, ["junk"])) found = f;
        else stack.push(...(f.subFolders || []));
      }
    } catch (e) {
      console.warn("SenderGuard: Spam-Ordner nicht gefunden", accountId, e);
    }
  }
  cache.set(accountId, found);
  return found;
}

/* ------------------------------------------------------------------ */
/* Bewerten & Wegräumen                                                */
/* ------------------------------------------------------------------ */

function createQueue() {
  return { items: [], disposed: 0 };
}

/**
 * Setzt/entfernt das rote Schlagwort und merkt gesperrte Mails zum Wegräumen vor.
 * Gibt true zurück, wenn sich etwas geändert hat.
 */
async function evaluateMessage(msg, ctx, queue) {
  if (!msg || msg.external || !msg.folder || isSkippedFolder(msg.folder)) return false;
  const { status } = classify(extractAddress(msg.author), ctx);
  const tags = msg.tags || [];
  const has = tags.includes(TAG_KEY);
  const wantTag = status !== "trusted";
  let changed = false;
  try {
    if (wantTag && !has) {
      await messenger.messages.update(msg.id, { tags: [...tags, TAG_KEY] });
      changed = true;
    } else if (!wantTag && has) {
      await messenger.messages.update(msg.id, { tags: tags.filter(t => t !== TAG_KEY) });
      changed = true;
    }
  } catch (e) {
    console.warn("SenderGuard: Nachricht nicht aktualisierbar", msg.id, e);
  }
  if (status === "blocked" && queue && !folderHasUse(msg.folder, DISPOSED_FOLDER_USES)) {
    queue.items.push(msg);
    changed = true;
  }
  return changed;
}

async function inChunks(ids, size, fn) {
  for (let i = 0; i < ids.length; i += size) await fn(ids.slice(i, i + size));
}

/** Verschiebt alle vorgemerkten Mails in Spam bzw. Papierkorb. */
async function flushQueue(queue, ctx) {
  const items = queue.items.splice(0);
  if (!items.length) return 0;
  let done = 0;

  const toTrash = [];
  if (ctx.settings.blockAction === "trash") {
    toTrash.push(...items.map(m => m.id));
  } else {
    const cache = new Map();
    const byAccount = new Map();
    for (const m of items) {
      const acc = m.folder.accountId;
      if (!byAccount.has(acc)) byAccount.set(acc, []);
      byAccount.get(acc).push(m.id);
    }
    for (const [accountId, ids] of byAccount) {
      for (const id of ids) {
        try { await messenger.messages.update(id, { junk: true }); } catch (e) { /* egal */ }
      }
      const junk = await findJunkFolder(accountId, cache);
      if (!junk) {
        console.warn("SenderGuard: Konto ohne Spam-Ordner, Mails gehen in den Papierkorb", accountId);
        toTrash.push(...ids);
        continue;
      }
      try {
        await inChunks(ids, 100, chunk => messenger.messages.move(chunk, junk.id));
        done += ids.length;
      } catch (e) {
        console.warn("SenderGuard: Verschieben in Spam fehlgeschlagen", e);
      }
    }
  }
  if (toTrash.length) {
    try {
      await inChunks(toTrash, 100, chunk => messenger.messages.delete(chunk, false));
      done += toTrash.length;
    } catch (e) {
      console.warn("SenderGuard: Löschen fehlgeschlagen", e);
    }
  }
  queue.disposed += done;
  return done;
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

const scanState = { running: false, abort: false, processed: 0, changed: 0, disposed: 0, days: null, finished: null, error: null };

async function runScan(days) {
  if (scanState.running) return scanState;
  Object.assign(scanState, { running: true, abort: false, processed: 0, changed: 0, disposed: 0, days, finished: null, error: null });
  try {
    await ensureTag();
    const ctx = await getContext();
    const queue = createQueue();
    const query = { messagesPerPage: 250 };
    if (days && days > 0) query.fromDate = new Date(Date.now() - days * 86400000);
    // Erst alles einsammeln, dann verschieben – sonst verändert sich die Liste während des Durchlaufs.
    for await (const msg of iterateList(messenger.messages.query(query), () => scanState.abort)) {
      if (scanState.abort) break;
      scanState.processed++;
      if (await evaluateMessage(msg, ctx, queue)) scanState.changed++;
    }
    await flushQueue(queue, ctx);
    scanState.disposed = queue.disposed;
  } catch (e) {
    scanState.error = String(e && e.message || e);
    console.error("SenderGuard: Prüfung fehlgeschlagen", e);
  } finally {
    scanState.running = false;
    scanState.finished = Date.now();
    await messenger.storage.local.set({
      lastScan: {
        at: scanState.finished, days, processed: scanState.processed,
        changed: scanState.changed, disposed: scanState.disposed, aborted: scanState.abort
      }
    });
  }
  return scanState;
}

/** Nach dem Vertrauen: nur bereits rot markierte Mails neu bewerten (schnell). */
async function reevaluateTagged() {
  const ctx = await getContext();
  const query = { tags: { mode: "any", tags: { [TAG_KEY]: true } }, messagesPerPage: 250 };
  for await (const msg of iterateList(messenger.messages.query(query))) {
    await evaluateMessage(msg, ctx, null);
  }
}

/** Alle Mails bestimmter Adressen neu bewerten; Domains brauchen eine Ordnerprüfung. */
async function reevaluateEntries(entries) {
  await ensureTag();
  if (entries.some(e => e.startsWith("@"))) {
    const { settings } = await loadState();
    runScan(settings.scanDays); // läuft im Hintergrund weiter
    return;
  }
  const ctx = await getContext();
  const queue = createQueue();
  for (const addr of entries) {
    try {
      for await (const msg of iterateList(messenger.messages.query({ author: addr, messagesPerPage: 250 }))) {
        if (extractAddress(msg.author) === addr) await evaluateMessage(msg, ctx, queue);
      }
    } catch (e) {
      console.warn("SenderGuard: Suche nach", addr, "fehlgeschlagen", e);
    }
  }
  await flushQueue(queue, ctx);
}

/* ------------------------------------------------------------------ */
/* Listen ändern                                                       */
/* ------------------------------------------------------------------ */

/** Fügt Einträge einer Liste hinzu und entfernt sie dabei aus der anderen. */
async function addEntries(list, rawEntries) {
  if (!LISTS.includes(list)) throw new Error("Unbekannte Liste: " + list);
  const other = list === "trusted" ? "blocked" : "trusted";
  const state = await loadState();
  const valid = [];
  const invalid = [];
  for (const raw of rawEntries) {
    const n = normalizeEntry(raw);
    if (n) valid.push(n); else if (String(raw).trim()) invalid.push(String(raw).trim());
  }
  const added = [...new Set(valid)].filter(v => !state[list].includes(v));
  if (added.length) {
    await messenger.storage.local.set({
      [list]: sortedUnique([...state[list], ...added]),
      [other]: state[other].filter(e => !added.includes(e))
    });
    afterChange(() => list === "trusted" ? reevaluateTagged() : reevaluateEntries(added));
  }
  return { added, invalid };
}

/** Entfernt Einträge; ohne Angabe der Liste aus beiden Listen. */
async function removeEntries(list, entries) {
  const state = await loadState();
  const lists = list ? [list] : LISTS;
  const removedTrusted = [];
  const removedAll = [];
  const update = {};
  for (const l of lists) {
    const removed = state[l].filter(t => entries.includes(t));
    if (!removed.length) continue;
    update[l] = state[l].filter(t => !removed.includes(t));
    removedAll.push(...removed);
    if (l === "trusted") removedTrusted.push(...removed);
  }
  if (removedAll.length) {
    await messenger.storage.local.set(update);
    // Nicht mehr vertraut → wieder rot markieren. Entsperrt → bleibt rot (unbekannt), nichts zu tun.
    afterChange(removedTrusted.length ? () => reevaluateEntries(removedTrusted) : null);
  }
  return { removed: removedAll };
}

/** Entfernt alle Einträge (Adresse und Domain), durch die Absender vertraut oder gesperrt sind. */
async function removeSenders(addresses) {
  const entries = [];
  for (const a of addresses) entries.push(a, "@" + domainOf(a));
  return removeEntries(null, entries);
}

async function setSettings(partial) {
  const { settings } = await loadState();
  const next = { ...settings, ...partial };
  if (!["junk", "trash"].includes(next.blockAction)) next.blockAction = "junk";
  await messenger.storage.local.set({ settings: next });
  if ("trustOwnIdentities" in partial && partial.trustOwnIdentities !== settings.trustOwnIdentities) {
    afterChange(() => partial.trustOwnIdentities ? reevaluateTagged() : runScan(next.scanDays));
  } else {
    afterChange(null);
  }
  return next;
}

/** Aktualisiert Anzeige (Banner, Badge) sofort und bewertet Mails im Hintergrund neu. */
function afterChange(work) {
  refreshDisplayedTabs();
  if (work) {
    Promise.resolve().then(work).then(refreshDisplayedTabs).catch(e => console.warn("SenderGuard:", e));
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
  ctx = ctx || await getContext();
  const address = extractAddress(msg.author);
  const name = extractName(msg.author);
  const cls = classify(address, ctx);
  const ownFolder = !!(msg.folder && isSkippedFolder(msg.folder));
  evaluateMessage(msg, ctx, null); // Markierung nebenbei korrigieren (ohne Verschieben)
  return {
    found: true,
    messageId: msg.id,
    address,
    name,
    domain: domainOf(address),
    status: cls.status,
    trusted: cls.status === "trusted",
    blocked: cls.status === "blocked",
    reason: cls.reason,
    entry: cls.entry,
    ownFolder,
    authWarning: await checkAuthentication(msg.id),
    nameWarning: cls.status === "trusted" ? null : nameSpoofWarning(name, address),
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
    let title;
    if (status.blocked) title = `Gesperrter Absender: ${status.address}`;
    else if (safe) title = `Vertrauenswürdig: ${status.address}`;
    else title = `Achtung – nicht vertrauenswürdig: ${status.address || "unbekannter Absender"}`;
    await messenger.messageDisplayAction.setBadgeText({ tabId, text: status.blocked ? "⛔" : safe ? "" : "!" });
    await messenger.messageDisplayAction.setBadgeBackgroundColor({ tabId, color: safe ? "#1a7f37" : status.blocked ? "#3b3b3b" : "#D70022" });
    await messenger.messageDisplayAction.setTitle({ tabId, title });
  } catch (e) { /* Tab ohne Button */ }
}

async function refreshDisplayedTabs() {
  let tabs = [];
  try { tabs = await messenger.tabs.query({}); } catch (e) { return; }
  const ctx = await getContext();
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
      console.warn("SenderGuard: Adressbuch nicht lesbar", id, e);
    }
  }
  // Gesperrte Absender werden durch einen Import nicht stillschweigend entsperrt.
  const { blocked } = await loadState();
  const blockedSet = new Set(blocked);
  const allowed = emails.filter(e => !blockedSet.has(normalizeEntry(e)));
  const res = await addEntries("trusted", allowed);
  return { found: emails.length, added: res.added.length, skippedBlocked: emails.length - allowed.length };
}

/* ------------------------------------------------------------------ */
/* Kontextmenü (Rechtsklick in der Nachrichtenliste)                   */
/* ------------------------------------------------------------------ */

const MENU = {
  root: "vl-root",
  trustAddress: "vl-add-address",
  trustDomain: "vl-add-domain",
  sep1: "vl-sep1",
  blockAddress: "vl-block-address",
  blockDomain: "vl-block-domain",
  sep2: "vl-sep2",
  remove: "vl-remove",
  sep3: "vl-sep3",
  options: "vl-options"
};

async function createMenus() {
  await messenger.menus.removeAll();
  const contexts = ["message_list"];
  const item = (id, title, extra) => messenger.menus.create({ id, parentId: MENU.root, title, contexts, ...extra });
  messenger.menus.create({ id: MENU.root, title: "SenderGuard", contexts, icons: { 32: "icons/shield.svg" } });
  item(MENU.trustAddress, "Absender vertrauen");
  item(MENU.trustDomain, "Ganze Domain des Absenders vertrauen");
  item(MENU.sep1, "", { type: "separator" });
  item(MENU.blockAddress, "Absender sperren");
  item(MENU.blockDomain, "Ganze Domain des Absenders sperren");
  item(MENU.sep2, "", { type: "separator" });
  item(MENU.remove, "Von der Liste entfernen");
  item(MENU.sep3, "", { type: "separator" });
  item(MENU.options, "Listen und Einstellungen …");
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

function blockVerb(settings) {
  return settings.blockAction === "trash" ? "löschen" : "in Spam";
}

messenger.menus.onShown.addListener(async (info) => {
  if (!info.contexts || !info.contexts.includes("message_list")) return;
  const firstPage = info.selectedMessages ? { id: null, messages: info.selectedMessages.messages } : null;
  const senders = await sendersOf(firstPage, 50);
  const ctx = await getContext();
  const classes = senders.map(a => ({ a, c: classify(a, ctx) }));
  const notTrusted = classes.filter(x => x.c.status !== "trusted").map(x => x.a);
  const notBlocked = classes.filter(x => x.c.status !== "blocked").map(x => x.a);
  const dom = list => [...new Set(list.map(a => "@" + domainOf(a)))];
  const trustDomains = dom(notTrusted);
  const blockDomains = dom(notBlocked);
  const removable = [...new Set(classes.map(x => x.c.entry).filter(Boolean))];
  const one = senders.length === 1 ? senders[0] : null;
  const verb = blockVerb(ctx.settings);

  await messenger.menus.update(MENU.trustAddress, {
    enabled: notTrusted.length > 0,
    title: one ? `„${shorten(one)}“ vertrauen` : `Absender vertrauen (${notTrusted.length})`
  });
  await messenger.menus.update(MENU.trustDomain, {
    enabled: trustDomains.length > 0,
    title: trustDomains.length === 1 ? `Ganze Domain „${shorten(trustDomains[0])}“ vertrauen` : `Domains der Absender vertrauen (${trustDomains.length})`
  });
  await messenger.menus.update(MENU.blockAddress, {
    enabled: notBlocked.length > 0,
    title: one ? `„${shorten(one)}“ sperren (${verb})` : `Absender sperren (${notBlocked.length}, ${verb})`
  });
  await messenger.menus.update(MENU.blockDomain, {
    enabled: blockDomains.length > 0,
    title: blockDomains.length === 1 ? `Ganze Domain „${shorten(blockDomains[0])}“ sperren` : `Domains der Absender sperren (${blockDomains.length})`
  });
  await messenger.menus.update(MENU.remove, {
    enabled: removable.length > 0,
    title: removable.length === 1 ? `„${shorten(removable[0])}“ von der Liste entfernen` : "Von der Liste entfernen"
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
  const domains = [...new Set(senders.map(a => "@" + domainOf(a)))];
  switch (info.menuItemId) {
    case MENU.trustAddress: await addEntries("trusted", senders); break;
    case MENU.trustDomain: await addEntries("trusted", domains); break;
    case MENU.blockAddress: await addEntries("blocked", senders); break;
    case MENU.blockDomain: await addEntries("blocked", domains); break;
    case MENU.remove: await removeSenders(senders); break;
  }
});

/* ------------------------------------------------------------------ */
/* Ereignisse                                                          */
/* ------------------------------------------------------------------ */

messenger.messages.onNewMailReceived.addListener(async (folder, messages) => {
  const ctx = await getContext();
  const queue = createQueue();
  for await (const msg of iterateList(Promise.resolve(messages))) {
    await evaluateMessage(msg, ctx, queue);
  }
  await flushQueue(queue, ctx);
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
      return addEntries(request.list || "trusted", request.entries || []);
    case "vl-remove":
      return removeEntries(request.list || null, request.entries || []);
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
    console.warn("SenderGuard: Banner-Skript nicht registrierbar", e);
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

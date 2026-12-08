// Lädt background.js mit einer Attrappe von "messenger" und testet die reinen Funktionen.
const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const noopEvent = { addListener() {} };
const handler = { get: (t, p) => (p in t ? t[p] : new Proxy(() => Promise.resolve([]), handler)) };
const messenger = new Proxy({
  messages: new Proxy({ onNewMailReceived: noopEvent }, handler),
  messageDisplay: new Proxy({ onMessagesDisplayed: noopEvent }, handler),
  menus: new Proxy({ onShown: noopEvent, onClicked: noopEvent }, handler),
  runtime: new Proxy({ onMessage: noopEvent, onInstalled: noopEvent, onStartup: noopEvent }, handler),
}, handler);

const ctx = vm.createContext({ messenger, console, Date, Promise, URL });
const code = fs.readFileSync(process.argv[2], "utf8") +
  "\n;globalThis.__t = { normalizeEntry, extractAddress, extractName, checkTrust, nameSpoofWarning, emailsFromVCard, isSkippedFolder };";
vm.runInContext(code, ctx);
const t = ctx.__t;

// normalizeEntry
assert.strictEqual(t.normalizeEntry("  Max@Firma.DE "), "max@firma.de");
assert.strictEqual(t.normalizeEntry("@firma.de"), "@firma.de");
assert.strictEqual(t.normalizeEntry("*@firma.de"), "@firma.de");
assert.strictEqual(t.normalizeEntry("Max Muster <max@firma.de>"), "max@firma.de");
assert.strictEqual(t.normalizeEntry("mailto:max@firma.de"), "max@firma.de");
assert.strictEqual(t.normalizeEntry("firma.de"), null);
assert.strictEqual(t.normalizeEntry("@firma"), null);
assert.strictEqual(t.normalizeEntry("a b@c.de"), null);

// extractAddress – nimmt immer die echte Adresse, nicht den Anzeigenamen
assert.strictEqual(t.extractAddress("PayPal <service@paypal.de>"), "service@paypal.de");
assert.strictEqual(t.extractAddress('"service@paypal.de" <evil@x.ru>'), "evil@x.ru");
assert.strictEqual(t.extractAddress('"<service@paypal.de>" <evil@x.ru>'), "evil@x.ru");
assert.strictEqual(t.extractAddress("plain@x.de"), "plain@x.de");
assert.strictEqual(t.extractAddress("Kein Absender"), "");
assert.strictEqual(t.extractAddress(""), "");

assert.strictEqual(t.extractName('"Max Muster" <max@firma.de>'), "Max Muster");

// checkTrust
const tc = { entries: new Set(["max@firma.de", "@bank.de"]), identities: new Set(["ich@privat.de"]) };
assert.strictEqual(t.checkTrust("max@firma.de", tc).reason, "address");
assert.strictEqual(t.checkTrust("info@bank.de", tc).reason, "domain");
assert.strictEqual(t.checkTrust("info@bank.de.evil.ru", tc).trusted, false);
assert.strictEqual(t.checkTrust("info@sub.bank.de", tc).trusted, false);
assert.strictEqual(t.checkTrust("ich@privat.de", tc).reason, "identity");
assert.strictEqual(t.checkTrust("anna@firma.de", tc).trusted, false);
assert.strictEqual(t.checkTrust("", tc).trusted, false);

// Anzeigename-Täuschung
assert.ok(t.nameSpoofWarning("service@paypal.de", "evil@x.ru"));
assert.strictEqual(t.nameSpoofWarning("Max Muster", "max@firma.de"), null);
assert.strictEqual(t.nameSpoofWarning("max@firma.de", "max@firma.de"), null);

// vCard
const v = "BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Max\r\nEMAIL;PREF=1:max@firma.de\r\nitem1.EMAIL;TYPE=work:max.muster@\r\n firma.de\r\nEND:VCARD";
assert.deepStrictEqual([...t.emailsFromVCard(v)], ["max@firma.de", "max.muster@firma.de"]);

assert.strictEqual(t.isSkippedFolder({ specialUse: ["sent"] }), true);
assert.strictEqual(t.isSkippedFolder({ specialUse: ["inbox"] }), false);
assert.strictEqual(t.isSkippedFolder({}), false);

console.log("Alle Tests bestanden.");

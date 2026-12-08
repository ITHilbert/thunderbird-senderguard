// Lädt background.js mit einer Attrappe von "messenger" und testet die reinen Funktionen.
// Aufruf: node test/test-logic.js senderguard/background.js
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
const code = fs.readFileSync(process.argv[2] || "senderguard/background.js", "utf8") +
  "\n;globalThis.__t = { normalizeEntry, extractAddress, extractName, classify, nameSpoofWarning, emailsFromVCard, isSkippedFolder, folderHasUse };";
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

// classify – drei Zustände, genaue Adresse vor Domain, Sperre vor Vertrauen
const c = {
  trusted: new Set(["max@firma.de", "@bank.de", "@firma2.de"]),
  blocked: new Set(["vertrieb@firma2.de", "@werbung.de"]),
  identities: new Set(["ich@privat.de"])
};
const st = (a) => t.classify(a, c);
assert.deepStrictEqual({ ...st("max@firma.de") }, { status: "trusted", reason: "address", entry: "max@firma.de" });
assert.deepStrictEqual({ ...st("info@bank.de") }, { status: "trusted", reason: "domain", entry: "@bank.de" });
assert.strictEqual(st("info@bank.de.evil.ru").status, "unknown");
assert.strictEqual(st("info@sub.bank.de").status, "unknown");
assert.strictEqual(st("ich@privat.de").reason, "identity");
assert.strictEqual(st("anna@firma.de").status, "unknown");
assert.strictEqual(st("").status, "unknown");
// Gesperrte Adresse in vertrauter Domain bleibt gesperrt
assert.deepStrictEqual({ ...st("vertrieb@firma2.de") }, { status: "blocked", reason: "address", entry: "vertrieb@firma2.de" });
assert.strictEqual(st("chef@firma2.de").status, "trusted");
// Gesperrte Domain
assert.deepStrictEqual({ ...st("angebot@werbung.de") }, { status: "blocked", reason: "domain", entry: "@werbung.de" });
// Vertraute Adresse in gesperrter Domain bleibt vertraut
c.trusted.add("kontakt@werbung.de");
assert.strictEqual(st("kontakt@werbung.de").status, "trusted");
// Eigene Adresse kann explizit gesperrt werden (Adresse schlägt Identität)
c.blocked.add("ich@privat.de");
assert.strictEqual(st("ich@privat.de").status, "blocked");

// Anzeigename-Täuschung
assert.ok(t.nameSpoofWarning("service@paypal.de", "evil@x.ru"));
assert.strictEqual(t.nameSpoofWarning("Max Muster", "max@firma.de"), null);
assert.strictEqual(t.nameSpoofWarning("max@firma.de", "max@firma.de"), null);

// vCard
const v = "BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Max\r\nEMAIL;PREF=1:max@firma.de\r\nitem1.EMAIL;TYPE=work:max.muster@\r\n firma.de\r\nEND:VCARD";
assert.deepStrictEqual([...t.emailsFromVCard(v)], ["max@firma.de", "max.muster@firma.de"]);

// Ordner
assert.strictEqual(t.isSkippedFolder({ specialUse: ["sent"] }), true);
assert.strictEqual(t.isSkippedFolder({ specialUse: ["inbox"] }), false);
assert.strictEqual(t.isSkippedFolder({}), false);
assert.strictEqual(t.folderHasUse({ specialUse: ["junk"] }, ["junk", "trash"]), true);

console.log("Alle Tests bestanden.");

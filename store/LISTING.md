# Katalogeintrag addons.thunderbird.net

Texte zum Einfügen in die Felder von addons.thunderbird.net (ATN). Laut ATN-Regeln sind in der Beschreibung **keine externen Links** erlaubt. Homepage und Support haben eigene Felder.

---

## Name
SenderGuard

## Add-on-URL (Slug)
senderguard

## Kurzbeschreibung / Summary — Deutsch (max. 250 Zeichen)
Schutz vor Phishing und lästigen Absendern: Mails von Absendern, die nicht auf Ihrer Vertrauensliste stehen, werden rot markiert und Links erst nach Bestätigung geöffnet. Gesperrte Absender landen automatisch im Spam oder Papierkorb.

## Summary — English (max. 250 characters)
Protection against phishing and pushy senders: mail from senders not on your trusted list is highlighted in red and links open only after confirmation. Blocked senders go straight to junk or trash.

## Kategorien
- Privacy & Security / Datenschutz & Sicherheit
- Message and News Reading / Nachrichten lesen (falls eine zweite Kategorie möglich ist)

## Schlagwörter / Tags
phishing, spam, whitelist, blacklist, blocklist, trusted senders, sender, security, junk, absender

## Homepage
https://github.com/ITHilbert/thunderbird-senderguard

## Support-Website
https://github.com/ITHilbert/thunderbird-senderguard/issues

## Lizenz
MIT License

---

## Beschreibung — Deutsch

Phishing-Mails sehen inzwischen täuschend echt aus. Ein falscher Klick reicht. SenderGuard dreht das Prinzip um: Nur Absender, denen Sie ausdrücklich vertrauen, erscheinen normal. Alles andere ist rot.

<b>Drei Zustände für jeden Absender</b>
✓ <b>Vertraut</b>: Die Mail erscheint normal.
⚠ <b>Unbekannt</b>: Die Mail wird rot markiert, mit Warnbanner und Link-Schutz.
⛔ <b>Gesperrt</b>: Die Mail landet automatisch im Spam-Ordner oder im Papierkorb, je nach Einstellung. Gedacht z. B. für aufdringliche Verkäufer, deren Adresse echt ist und die kein Spamfilter erkennt.

<b>Funktionen</b>
• Rechtsklick in der Nachrichtenliste → SenderGuard: Absender oder ganze Domain vertrauen oder sperren
• Button „SenderGuard“ in der geöffneten Mail mit Status und allen Aktionen
• Warnbanner mit der <i>tatsächlichen</i> Absenderadresse, nicht nur dem frei wählbaren Anzeigenamen
• Link-Schutz: Bevor ein Link aus einer unbekannten Mail öffnet, sehen Sie das echte Ziel. Täuscht der Linktext eine andere Domain vor, gibt es eine deutliche Warnung.
• Warnung bei vorgetäuschtem Anzeigenamen wie "service@bank.de" &lt;betrug@xyz.example&gt;
• Warnung, wenn der Mailserver eine fehlgeschlagene DMARC- oder SPF-Prüfung meldet, auch bei vertrauten Absendern
• Genaue Adresse vor Domain: @firma.de vertrauen und trotzdem vertrieb@firma.de sperren
• Import bekannter Kontakte aus Ihren Adressbüchern
• Prüfung vorhandener Mails für einen wählbaren Zeitraum
• Ihre eigenen Adressen gelten automatisch als vertrauenswürdig. Gesendete Mails, Entwürfe und Vorlagen bleiben unberührt.

<b>Erste Schritte</b>
1. Nach der Installation öffnet sich die Einstellungsseite: Adressbuch importieren.
2. „Ordner jetzt prüfen“ klicken.
3. Weitere Absender per Rechtsklick vertrauen oder sperren.

<b>Datenschutz</b>
SenderGuard arbeitet ausschließlich lokal. Es werden keine Daten an den Entwickler oder Dritte übertragen. Es gibt kein Tracking und keinen nachgeladenen Code. Mails werden nie endgültig gelöscht, „Löschen“ heißt Papierkorb. Die vollständige Datenschutzerklärung finden Sie im Datenschutz-Abschnitt dieser Seite.

SenderGuard ist kostenlos und quelloffen (MIT). Die Bedienoberfläche ist derzeit auf Deutsch.

---

## Description — English

Phishing mail looks more convincing every day, and one wrong click is enough. SenderGuard turns things around: only senders you explicitly trust look normal. Everything else is red.

<b>Three states for every sender</b>
✓ <b>Trusted</b>: shown normally
⚠ <b>Unknown</b>: highlighted in red, with a warning banner and link protection
⛔ <b>Blocked</b>: moved to the junk folder or trash automatically (your choice). Useful for pushy sales people with real addresses that spam filters don't catch.

<b>Features</b>
• Right-click in the message list → SenderGuard: trust or block a sender or a whole domain
• "SenderGuard" button in the message header with status and all actions
• Warning banner showing the <i>real</i> sender address, not just the display name
• Link protection: see the real target before a link from an unknown sender opens, with a clear warning if the link text pretends to be a different domain
• Warns about spoofed display names such as "service@bank.com" &lt;fraud@xyz.example&gt;
• Warns when your mail server reports a failed DMARC or SPF check, even for trusted senders
• Exact address beats domain: trust @company.com but block sales@company.com
• Import known contacts from your address books
• Check existing mail for a selectable period

<b>Privacy</b>
SenderGuard works entirely locally. No data is sent to the developer or third parties, there is no tracking and no remote code. Mail is never deleted permanently; "delete" means trash.

SenderGuard is free and open source (MIT). The user interface is currently in German.

---

## Datenschutzerklärung (Feld „Privacy Policy“)

Den vollständigen Text aus `PRIVACY.md` einfügen. Laut ATN muss es der Volltext sein, ein Link reicht nicht.

---

## Hinweise für die Prüfer (Feld „Notes to Reviewer“, Englisch)

SenderGuard is plain JavaScript (Manifest V3). There is no build step, no minification, no bundler and no third-party libraries. The submitted XPI is a plain ZIP of the `senderguard/` folder of the public repository (`build.ps1`).

Permissions and why they are needed:
- messagesRead: read the sender (From header) and the Authentication-Results header to classify the sender and detect failed DMARC/SPF checks.
- messagesUpdate: set/remove the "untrusted" tag and mark blocked mail as junk.
- messagesMove: move mail from blocked senders to the account's junk folder.
- messagesDelete: move mail from blocked senders to the trash, if the user chose "trash" instead of "junk". Called with skipTrash = false only; nothing is deleted permanently.
- messagesTags / messagesTagsList: create the red "Nicht vertrauenswürdig" tag once and check whether it already exists.
- accountsRead: find the junk folder per account and read the user's own identities (trusted automatically).
- addressBooks: only when the user clicks "Import" in the settings, read email addresses from the selected address books.
- scripting: register the message display script (warning banner and link confirmation dialog).
- menus: context menu in the message list.
- storage: store the two lists and settings locally.

No data leaves the user's computer. External URLs (PayPal donation, GitHub project, confirmed email links) are opened via messenger.windows.openDefaultBrowser() only after an explicit user click. No innerHTML or eval is used; all DOM is created with createElement/textContent.

How to test:
1. Install, the options page opens. Optionally import an address book.
2. Open test/test-phishing.eml from the repository (File → Open → Saved Message). The banner shows the real sender, the spoofed display name and the failed DMARC check. Clicking the link "www.sparkasse.de/login" shows the confirmation dialog with the real target example.com.
3. Right-click a message → SenderGuard → "… sperren": the sender is blocked and their messages are moved to the junk folder.

# SenderGuard für Thunderbird

**Schutz vor Phishing, Spam und lästigen Absendern, mit zwei Listen: vertrauenswürdig und gesperrt.**

- Mails von Absendern, die **nicht auf der Vertrauensliste** stehen, werden **rot** markiert. Links darin werden vor dem Öffnen angezeigt und müssen bestätigt werden.
- Mails von **gesperrten Absendern** landen automatisch im **Spam-Ordner** oder im **Papierkorb**. Gedacht ist das z. B. für aufdringliche Verkäufer mit echter Firmenadresse.

> *English summary: A Thunderbird add-on with a trusted-senders list and a blocklist. Mail from senders not on your trusted list is highlighted in red, with warnings about spoofed display names, failed DMARC/SPF checks and deceptive links. Mail from blocked senders is moved to the junk folder or trash automatically.*

[![Spenden](https://img.shields.io/badge/Spenden-Projekt%20unterst%C3%BCtzen-ff5e5b?style=for-the-badge)](https://paypal.me/JoergHilbert)

| Warnbanner | Link-Schutz |
|---|---|
| ![Warnbanner mit echter Absenderadresse](store/images/1-warnbanner.png) | ![Link-Schutz zeigt das echte Ziel](store/images/2-link-schutz.png) |
| **Vertrauensliste** | **Sperrliste** |
| ![Vertrauensliste](store/images/3-vertrauensliste.png) | ![Sperrliste](store/images/4-sperrliste.png) |

---

## Warum?

Phishing-Mails sehen inzwischen täuschend echt aus. Ein falscher Klick reicht. Statt zu raten, welche Mail gefährlich ist, dreht SenderGuard das Prinzip um: **Nur Absender, denen Sie ausdrücklich vertrauen, erscheinen normal. Alles andere ist rot.**

Dazu kommen Absender, die nicht gefährlich, aber lästig sind. Spamfilter erkennen solche Mails oft nicht, weil Domain und Adresse echt sind. Sperren Sie diese Absender einmal, und ihre Mails sehen Sie nie wieder im Posteingang.

## Funktionen

Jeder Absender hat genau einen Status:

| Status | Darstellung | Was passiert |
|---|---|---|
| ✓ **Vertraut** | normal | nichts |
| ⚠ **Unbekannt** | **rot** markiert (Schlagwort „Nicht vertrauenswürdig“) | Warnbanner, Link-Schutz |
| ⛔ **Gesperrt** | – | Mail wird automatisch in **Spam** verschoben oder **gelöscht** (Papierkorb), je nach Einstellung |

- 🖱️ **Rechtsklick-Menü** in der Nachrichtenliste → **SenderGuard**: Absender bzw. ganze Domain vertrauen oder sperren, von der Liste entfernen
- 🛡️ **Button „SenderGuard“** in der geöffneten Mail: zeigt die echte Adresse und den Status, mit Vertrauen, Sperren und Entfernen
- ⚠️ **Warnbanner** oben in der Mail mit der *tatsächlichen* Absenderadresse und den Buttons **vertrauen** und **sperren**
- 🔗 **Link-Schutz**: Ein Klick auf einen Link in einer nicht vertrauenswürdigen Mail zeigt zuerst das echte Ziel. Täuscht der Linktext eine andere Domain vor, gibt es eine deutliche Warnung. Direkt im Dialog lässt sich der Absender sperren.
- 🎭 **Erkennung von Täuschungen**:
  - Anzeigename enthält eine andere Adresse, z. B. `"service@bank.de" <betrug@xyz.ru>`
  - Mailserver meldet eine fehlgeschlagene DMARC- oder SPF-Prüfung. Das gilt auch für Absender auf der Vertrauensliste.
- 🎯 **Feine Regeln**: Eine genaue Adresse hat Vorrang vor der Domain. Sie können z. B. `@firma.de` vertrauen und trotzdem `vertrieb@firma.de` sperren.
- 📇 **Import aus Adressbüchern** in die Vertrauensliste. Gesperrte Absender bleiben gesperrt.
- 🔍 **Prüfung vorhandener Mails** für einen wählbaren Zeitraum (30 Tage bis alle Mails)
- 👤 Eigene Adressen gelten automatisch als vertrauenswürdig. Gesendete Mails, Entwürfe und Vorlagen werden nie markiert oder verschoben.

## Installation

1. Die neueste `senderguard-x.y.z.xpi` unter [Releases](https://github.com/ITHilbert/thunderbird-senderguard/releases/latest) herunterladen
2. In Thunderbird: **≡ → Add-ons und Themes** öffnen
3. Zahnrad-Symbol → **Add-on aus Datei installieren …** → die `.xpi`-Datei auswählen
4. Den Berechtigungen zustimmen. Anschließend öffnet sich die Einstellungsseite.

**Voraussetzung:** Thunderbird 128 oder neuer

> **Umstieg von Version 1.0 oder 1.1:** Ab Version 1.2 hat SenderGuard eine neue, dauerhafte Add-on-ID (`senderguard@it-hilbert.com`). Thunderbird sieht es deshalb als neues Add-on.
> 1. In der alten Version: Einstellungen → „Liste exportieren“ bei beiden Listen öffnen und den Text kopieren.
> 2. Die neue Version installieren und die Listen dort über „Mehrere Adressen auf einmal …“ einfügen.
> 3. Die alte Version („Absender-Vertrauensliste“ bzw. SenderGuard 1.1) entfernen.

## Erste Schritte

1. **Adressbuch importieren**: In den Einstellungen die gewünschten Adressbücher auswählen und importieren.
2. **Ordner jetzt prüfen**: Markiert die vorhandenen Mails im gewählten Zeitraum. Die Seite bis zum Ende der Prüfung geöffnet lassen.
3. Neue Mails werden ab jetzt automatisch geprüft.
4. Lästige Absender per Rechtsklick → **SenderGuard → „…“ sperren**.

## Bedienung

| Aktion | Wo |
|---|---|
| Absender vertrauen | Rechtsklick auf eine Mail → **SenderGuard → „…“ vertrauen**, Button **SenderGuard** in der Mail, oder **Absender vertrauen** im roten Banner |
| Absender sperren | Rechtsklick → **SenderGuard → „…“ sperren**, Button **SenderGuard**, **⛔ Absender sperren** im roten Banner oder im Link-Dialog |
| Ganze Domain vertrauen oder sperren (z. B. `@firma.de`) | gleiche Stellen, Eintrag **Domain …** |
| Von der Liste entfernen oder entsperren | Rechtsklick → **… von der Liste entfernen**, im Button-Popup, im Banner einer gesperrten Mail, oder in den Einstellungen bei jedem Eintrag |
| Spam oder Papierkorb einstellen | Einstellungen → **Gesperrte Absender → Mails gesperrter Absender** |
| Viele Adressen auf einmal einfügen oder exportieren | Einstellungen → „Mehrere Adressen auf einmal …“ (bei beiden Listen) |

## Wichtige Hinweise

- **Löschen heißt Papierkorb.** SenderGuard löscht nie endgültig. Gesperrte Mails finden Sie im Spam-Ordner oder Papierkorb wieder.
- **Entsperren holt Mails nicht zurück.** Bereits weggeräumte Mails bleiben im Spam-Ordner bzw. Papierkorb. Neue Mails kommen wieder an.
- **Gefälschte Absender:** Eine Absenderadresse kann gefälscht werden. SenderGuard wertet deshalb zusätzlich die `Authentication-Results` Ihres Mailservers aus und warnt bei fehlgeschlagener DMARC- oder SPF-Prüfung. Bleiben Sie trotzdem skeptisch, wenn eine Mail zu ungewöhnlichen Handlungen auffordert.
- **IMAP-Konten:** Das Schlagwort wird auf dem Server gespeichert. Andere Mailprogramme sehen es eventuell auch.
- **Datenschutz:** Die Listen bleiben lokal in Ihrem Thunderbird-Profil. SenderGuard sendet keine Daten nach außen. Details stehen in der [Datenschutzerklärung](PRIVACY.md).
- **Deinstallation:** Bereits gesetzte rote Schlagwörter bleiben an den Mails. Sie lassen sich in Thunderbird über die Schlagwort-Verwaltung löschen.

## Entwicklung

```
senderguard/            Quellcode des Add-ons (Manifest V3)
├── background.js       Logik: Listen, Markierung, Spam/Papierkorb, Kontextmenü, Ordnerprüfung
├── content/            Warnbanner und Link-Schutz in der angezeigten Mail
├── popup/              Popup des Buttons „SenderGuard“
├── options/            Einstellungsseite
└── icons/
test/
├── test-logic.js       Tests der Adress- und Listenlogik (Node.js)
└── test-phishing.eml   Harmlose Test-Phishing-Mail zum Ausprobieren
store/                  Katalogeintrag für addons.thunderbird.net
├── LISTING.md          Texte, Kategorien, Hinweise für die Prüfer
├── images/             Icon und Screenshots (Beispieldaten)
├── screens/            Demo-Seiten für die Screenshots
└── render.ps1          Erzeugt Icon und Screenshots (Microsoft Edge, headless)
build.ps1               Baut die .xpi-Datei
PRIVACY.md              Datenschutzerklärung
```

**Bauen** (Windows PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1
```

**Tests ausführen:**

```powershell
node test/test-logic.js senderguard/background.js
```

**Ausprobieren:** `test/test-phishing.eml` in Thunderbird öffnen (Datei → Öffnen → Gespeicherte Nachricht). Das Banner zeigt alle Warnungen. Der Link führt in Wahrheit zu `example.com` und löst den Link-Schutz aus.

## Unterstützen

SenderGuard ist kostenlos und bleibt kostenlos. Wenn es Ihnen hilft und Sie Danke sagen möchten, freue ich mich über eine freiwillige Spende: **[paypal.me/JoergHilbert](https://paypal.me/JoergHilbert)**. Alle Funktionen gehen natürlich auch ohne.

*SenderGuard is free and stays free. If it saved you from a phishing click and you want to say thanks, you can buy me a coffee: **[paypal.me/JoergHilbert](https://paypal.me/JoergHilbert)**, completely voluntary.*

Fehler und Ideen gerne als [Issue](https://github.com/ITHilbert/thunderbird-senderguard/issues) melden.

## Lizenz

[MIT](LICENSE) © 2026 Jörg Hilbert

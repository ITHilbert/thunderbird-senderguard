# Absender-Vertrauensliste für Thunderbird

**Schutz vor Phishing und Spam durch eine Liste vertrauenswürdiger Absender.**
Jede Mail von einem Absender, der nicht auf Ihrer Liste steht, wird in Thunderbird **rot** markiert. Links in solchen Mails werden vor dem Öffnen angezeigt und müssen bestätigt werden.

> *English summary: A Thunderbird add-on that highlights every email in red whose sender is not on your personal trusted-senders list, warns about spoofed display names and failed DMARC/SPF checks, and asks for confirmation before opening links from untrusted mail.*

[![Spenden](https://img.shields.io/badge/Spenden-Projekt%20unterst%C3%BCtzen-ff5e5b?style=for-the-badge)](https://paypal.me/JoergHilbert)

---

## Warum?

Phishing-Mails sehen inzwischen täuschend echt aus. Ein falscher Klick reicht. Statt zu raten, welche Mail gefährlich ist, dreht dieses Add-on das Prinzip um: **Nur Absender, denen Sie ausdrücklich vertrauen, erscheinen normal. Alles andere ist rot.**

## Funktionen

- 🔴 **Rote Markierung** aller Mails von unbekannten Absendern in der Nachrichtenliste (über das Schlagwort „Nicht vertrauenswürdig“)
- 🖱️ **Rechtsklick-Menü** in der Nachrichtenliste: Absender vertrauen, ganze Domain vertrauen, von der Liste entfernen
- 🛡️ **Button „Vertrauensliste“** in der geöffneten Mail: zeigt die echte Adresse und den Status, mit Hinzufügen und Entfernen
- ⚠️ **Warnbanner** oben in der Mail mit der *tatsächlichen* Absenderadresse, nicht nur dem frei wählbaren Anzeigenamen
- 🔗 **Link-Schutz**: Ein Klick auf einen Link in einer nicht vertrauenswürdigen Mail zeigt zuerst das echte Ziel. Täuscht der Linktext eine andere Domain vor, gibt es eine deutliche Warnung.
- 🎭 **Erkennung von Täuschungen**:
  - Anzeigename enthält eine andere Adresse, z. B. `"service@bank.de" <betrug@xyz.ru>`
  - Mailserver meldet eine fehlgeschlagene DMARC- oder SPF-Prüfung. Das gilt auch für Absender auf der Liste.
- 📇 **Import aus Adressbüchern**, damit Ihre bekannten Kontakte sofort vertraut sind
- 🔍 **Prüfung vorhandener Mails** für einen wählbaren Zeitraum (30 Tage bis alle Mails)
- 👤 Eigene Adressen gelten automatisch als vertrauenswürdig. Gesendete Mails, Entwürfe und Vorlagen werden nie markiert.

## Installation

1. Die neueste `vertrauensliste-x.y.z.xpi` unter [Releases](https://github.com/ITHilbert/thunderbird-vertrauensliste/releases/latest) herunterladen
2. In Thunderbird: **≡ → Add-ons und Themes** öffnen
3. Zahnrad-Symbol → **Add-on aus Datei installieren …** → die `.xpi`-Datei auswählen
4. Den Berechtigungen zustimmen. Anschließend öffnet sich die Einstellungsseite.

**Voraussetzung:** Thunderbird 128 oder neuer

## Erste Schritte

1. **Adressbuch importieren**: In den Einstellungen die gewünschten Adressbücher auswählen und importieren.
2. **Ordner jetzt prüfen**: Markiert die vorhandenen Mails im gewählten Zeitraum. Die Seite bis zum Ende der Prüfung geöffnet lassen.
3. Neue Mails werden ab jetzt automatisch geprüft.

## Bedienung

| Aktion | Wo |
|---|---|
| Absender vertrauen | Rechtsklick auf eine Mail → **Vertrauensliste → „…“ vertrauen**, Button **Vertrauensliste** in der geöffneten Mail, oder **Absender vertrauen** im roten Banner |
| Ganze Domain vertrauen (z. B. `@firma.de`) | gleiche Stellen, Eintrag **Domain … vertrauen** |
| Von der Liste entfernen | Rechtsklick → **… von der Liste entfernen**, im Button-Popup, oder in den Einstellungen bei jedem Eintrag |
| Liste verwalten, Einstellungen | Add-ons-Manager → Absender-Vertrauensliste → **Einstellungen** |
| Viele Adressen auf einmal einfügen oder exportieren | Einstellungen → „Mehrere Adressen auf einmal einfügen / Liste exportieren“ |

## Wichtige Hinweise

- **Gefälschte Absender:** Eine Absenderadresse kann gefälscht werden. Das Add-on wertet deshalb zusätzlich die `Authentication-Results` Ihres Mailservers aus und warnt bei fehlgeschlagener DMARC- oder SPF-Prüfung. Bleiben Sie trotzdem skeptisch, wenn eine Mail zu ungewöhnlichen Handlungen auffordert.
- **IMAP-Konten:** Das Schlagwort wird auf dem Server gespeichert. Andere Mailprogramme sehen es eventuell auch.
- **Datenschutz:** Die Liste bleibt lokal in Ihrem Thunderbird-Profil. Das Add-on sendet keine Daten nach außen.
- **Deinstallation:** Bereits gesetzte rote Schlagwörter bleiben an den Mails. Sie lassen sich in Thunderbird über die Schlagwort-Verwaltung löschen.

## Entwicklung

```
vertrauensliste/        Quellcode des Add-ons (Manifest V3)
├── background.js       Logik: Liste, Markierung, Kontextmenü, Ordnerprüfung
├── content/            Warnbanner und Link-Schutz in der angezeigten Mail
├── popup/              Popup des Buttons „Vertrauensliste“
├── options/            Einstellungsseite
└── icons/
test/
├── test-logic.js       Tests der Adress- und Listenlogik (Node.js)
└── test-phishing.eml   Harmlose Test-Phishing-Mail zum Ausprobieren
build.ps1               Baut die .xpi-Datei
```

**Bauen** (Windows PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1
```

**Tests ausführen:**

```powershell
node test/test-logic.js vertrauensliste/background.js
```

**Ausprobieren:** `test/test-phishing.eml` in Thunderbird öffnen (Datei → Öffnen → Gespeicherte Nachricht). Das Banner zeigt alle Warnungen. Der Link führt in Wahrheit zu `example.com` und löst den Link-Schutz aus.

## Unterstützen

Das Add-on ist kostenlos und bleibt kostenlos. Wenn es Ihnen hilft und Sie Danke sagen möchten, freue ich mich über eine freiwillige Spende: **[paypal.me/JoergHilbert](https://paypal.me/JoergHilbert)**. Alle Funktionen gehen natürlich auch ohne.

*The add-on is free and stays free. If it saved you from a phishing click and you want to say thanks, you can buy me a coffee: **[paypal.me/JoergHilbert](https://paypal.me/JoergHilbert)**, completely voluntary.*

Fehler und Ideen gerne als [Issue](https://github.com/ITHilbert/thunderbird-vertrauensliste/issues) melden.

## Lizenz

[MIT](LICENSE) © 2026 Jörg Hilbert

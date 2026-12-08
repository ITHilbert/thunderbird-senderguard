# Datenschutzerklärung SenderGuard

*English version below.*

## Kurzfassung

SenderGuard verarbeitet alle Daten ausschließlich lokal in Ihrem Thunderbird. Es werden keine Daten an den Entwickler oder an Dritte übertragen. Es gibt keine Analyse, kein Tracking und keine Werbung.

## Welche Daten SenderGuard verarbeitet

- **Absenderadressen und Kopfzeilen Ihrer E-Mails** (Absender, Ordner, Schlagwörter und die Kopfzeile `Authentication-Results`). Damit ermittelt SenderGuard, ob ein Absender vertraut, unbekannt oder gesperrt ist, und ob die Echtheitsprüfung des Mailservers fehlgeschlagen ist.
- **Inhalt der angezeigten E-Mail.** Das Warnbanner und der Link-Schutz laufen innerhalb der geöffneten Nachricht. Sie lesen nur das Ziel eines angeklickten Links, um es Ihnen vor dem Öffnen anzuzeigen.
- **Adressbücher.** Nur wenn Sie in den Einstellungen ausdrücklich „Importieren“ wählen, liest SenderGuard die E-Mail-Adressen der gewählten Adressbücher und übernimmt sie in die Vertrauensliste.
- **Ihre eigenen Kontoadressen.** Sie werden gelesen, damit Ihre eigenen Adressen automatisch als vertrauenswürdig gelten. Diese Funktion lässt sich abschalten.

## Was SenderGuard speichert

Ausschließlich im lokalen Speicher des Add-ons in Ihrem Thunderbird-Profil:
- die Vertrauensliste und die Sperrliste (E-Mail-Adressen und Domains),
- Ihre Einstellungen,
- eine Zusammenfassung der letzten Ordnerprüfung (Datum und Anzahl).

Zusätzlich setzt SenderGuard an E-Mails das Schlagwort „Nicht vertrauenswürdig“. Bei IMAP-Konten speichert Thunderbird Schlagwörter auf Ihrem eigenen Mailserver. Mails gesperrter Absender verschiebt SenderGuard in den Spam-Ordner oder Papierkorb Ihres eigenen Kontos.

## Was SenderGuard nicht tut

- Es sendet keine Daten über das Internet und nimmt keine Verbindung zu Servern des Entwicklers oder Dritter auf.
- Es lädt keinen Code aus dem Internet nach.
- Es löscht keine E-Mails endgültig.

## Externe Links

Die Buttons „Spenden via PayPal“ und „Projekt auf GitHub“ sowie bestätigte Links aus E-Mails öffnet SenderGuard nur auf Ihren ausdrücklichen Klick in Ihrem Standardbrowser. Für diese Websites gelten deren eigene Datenschutzbestimmungen.

## Löschen der Daten

Beim Entfernen des Add-ons löscht Thunderbird die gespeicherten Listen und Einstellungen. Bereits gesetzte Schlagwörter lassen sich in Thunderbird über die Schlagwort-Verwaltung entfernen.

## Kontakt

Jörg Hilbert, IT-Hilbert GmbH. Fragen bitte als Issue unter https://github.com/ITHilbert/thunderbird-senderguard/issues

---

# Privacy Policy SenderGuard

## Summary

SenderGuard processes all data locally inside your Thunderbird. No data is transmitted to the developer or to any third party. There is no analytics, no tracking and no advertising.

## Data processed

- **Sender addresses and headers of your emails** (sender, folder, tags and the `Authentication-Results` header). They are used to decide whether a sender is trusted, unknown or blocked, and whether the mail server's authentication check failed.
- **Content of the displayed email.** The warning banner and the link protection run inside the opened message. They only read the target of a clicked link to show it to you before opening.
- **Address books.** Only when you explicitly click "Import" in the settings, SenderGuard reads the email addresses of the selected address books and adds them to the trusted list.
- **Your own account addresses**, so that your own addresses are trusted automatically (can be switched off).

## Data stored

Only in the add-on's local storage inside your Thunderbird profile: the trusted list and the blocklist (email addresses and domains), your settings, and a summary of the last folder check (date and counts). SenderGuard also sets the tag "Nicht vertrauenswürdig" (untrusted) on emails; for IMAP accounts Thunderbird stores tags on your own mail server. Mail from blocked senders is moved to the junk folder or trash of your own account.

## What SenderGuard does not do

It does not send any data over the internet, does not contact servers of the developer or third parties, does not load remote code, and never deletes emails permanently.

## External links

The "Donate via PayPal" and "Project on GitHub" buttons and confirmed links from emails are opened in your default browser only when you explicitly click them. Those websites have their own privacy policies.

## Deleting data

Removing the add-on deletes the stored lists and settings. Tags already set can be removed via Thunderbird's tag settings.

## Contact

Jörg Hilbert, IT-Hilbert GmbH. Questions: https://github.com/ITHilbert/thunderbird-senderguard/issues

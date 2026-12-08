/* Absender-Vertrauensliste – Warnbanner und Link-Schutz in der angezeigten Mail */
(() => {
  "use strict";
  if (window.__vlBannerLoaded) return;
  window.__vlBannerLoaded = true;

  const api = globalThis.messenger || globalThis.browser;
  // Bis der Status bekannt ist, sind Links sicherheitshalber geschützt.
  let guardActive = true;
  let current = null;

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
    if (at < 0) return el("span", { class: "vl-addr" }, address || "(keine Adresse)");
    return el("span", { class: "vl-addr" }, address.slice(0, at + 1), el("b", {}, address.slice(at + 1)));
  }

  async function send(msg) {
    try { return await api.runtime.sendMessage(msg); } catch (e) { return null; }
  }

  function render(status) {
    current = status;
    const old = document.getElementById("vl-banner");
    if (old) old.remove();
    if (!status || !status.found) return;

    const settings = status.settings || {};
    const danger = !status.trusted || !!status.authWarning;
    guardActive = danger && settings.guardLinks !== false && !status.ownFolder;

    if (settings.showBanner === false || status.ownFolder) return;

    const blockTarget = settings.blockAction === "trash" ? "Papierkorb" : "Spam-Ordner";
    let banner;
    if (status.blocked) {
      const why = status.reason === "domain" ? `über die Domain ${status.entry}` : "";
      banner = el("div", { id: "vl-banner", class: "vl-blocked", role: "alert" },
        el("div", { class: "vl-title" }, "⛔ Gesperrter Absender"),
        el("div", { class: "vl-line" }, "Absenderadresse: ", addressNode(status.address), why && el("span", { class: "vl-small" }, " – " + why)),
        el("div", { class: "vl-line vl-small" }, `Neue Mails von diesem Absender landen automatisch im ${blockTarget}.`),
        el("div", { class: "vl-actions" },
          el("button", { type: "button", class: "vl-btn vl-btn-secondary", onclick: () => update({ type: "vl-remove", list: "blocked", entries: [status.entry] }) },
            `Entsperren (${status.entry})`)
        )
      );
    } else if (!status.trusted) {
      const buttons = el("div", { class: "vl-actions" },
        status.address && el("button", { type: "button", class: "vl-btn", onclick: () => trust([status.address]) }, "Absender vertrauen"),
        status.domain && el("button", { type: "button", class: "vl-btn vl-btn-secondary", onclick: () => trust(["@" + status.domain]) }, `Domain @${status.domain} vertrauen`),
        status.address && el("span", { class: "vl-spacer" }),
        status.address && el("button", { type: "button", class: "vl-btn vl-btn-block", title: `Mails dieses Absenders kommen in den ${blockTarget}`, onclick: () => block([status.address]) }, "⛔ Absender sperren"),
        status.domain && el("button", { type: "button", class: "vl-btn vl-btn-block-secondary", title: `Alle Mails von @${status.domain} kommen in den ${blockTarget}`, onclick: () => block(["@" + status.domain]) }, `Domain @${status.domain} sperren`)
      );
      banner = el("div", { id: "vl-banner", class: "vl-danger", role: "alert" },
        el("div", { class: "vl-title" }, "⚠ Absender steht NICHT auf Ihrer Vertrauensliste"),
        el("div", { class: "vl-line" }, "Tatsächliche Absenderadresse: ", addressNode(status.address)),
        status.nameWarning && el("div", { class: "vl-line vl-strong" }, "⚠ " + status.nameWarning),
        status.authWarning && el("div", { class: "vl-line vl-strong" }, "⚠ " + status.authWarning),
        guardActive && el("div", { class: "vl-line vl-small" }, "Links in dieser Mail werden vor dem Öffnen angezeigt und müssen bestätigt werden."),
        buttons
      );
    } else if (status.authWarning) {
      banner = el("div", { id: "vl-banner", class: "vl-warn", role: "alert" },
        el("div", { class: "vl-title" }, "⚠ Absender steht auf der Liste – aber die Mail ist möglicherweise gefälscht"),
        el("div", { class: "vl-line" }, "Absenderadresse: ", addressNode(status.address)),
        el("div", { class: "vl-line vl-strong" }, status.authWarning),
        guardActive && el("div", { class: "vl-line vl-small" }, "Links in dieser Mail werden vor dem Öffnen angezeigt und müssen bestätigt werden.")
      );
    } else {
      const why = status.reason === "domain" ? ` (Domain ${status.entry})`
        : status.reason === "identity" ? " (eigene Adresse)" : "";
      banner = el("div", { id: "vl-banner", class: "vl-ok" },
        el("span", {}, "✓ Vertrauenswürdiger Absender: "), addressNode(status.address), el("span", { class: "vl-small" }, why)
      );
    }
    (document.body || document.documentElement).prepend(banner);
  }

  async function update(message) {
    const res = await send(message);
    if (res) refresh();
  }

  function trust(entries) {
    return update({ type: "vl-add", list: "trusted", entries });
  }

  function block(entries) {
    return update({ type: "vl-add", list: "blocked", entries });
  }

  async function refresh() {
    render(await send({ type: "vl-banner-status" }));
  }

  /* ---------------- Link-Schutz ---------------- */

  function hostOf(url) {
    try { return new URL(url).hostname.toLowerCase(); } catch (e) { return ""; }
  }

  /** Erkennt, wenn der sichtbare Linktext eine andere Domain vortäuscht. */
  function textHostMismatch(text, href) {
    const t = (text || "").trim().toLowerCase();
    const m = t.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[\/:?#]|$)/);
    if (!m) return null;
    const shown = m[1].replace(/^www\./, "");
    const real = hostOf(href).replace(/^www\./, "");
    if (!real || real === shown || real.endsWith("." + shown)) return null;
    return shown;
  }

  function closeOverlay() {
    const o = document.getElementById("vl-overlay");
    if (o) o.remove();
  }

  function showOverlay(href, text) {
    closeOverlay();
    const host = hostOf(href);
    const shown = textHostMismatch(text, href);
    const openable = /^https?:\/\//i.test(href);
    const cancel = el("button", { type: "button", class: "vl-btn", onclick: closeOverlay }, "Abbrechen");
    const overlay = el("div", { id: "vl-overlay", onclick: (e) => { if (e.target.id === "vl-overlay") closeOverlay(); } },
      el("div", { class: "vl-dialog", role: "dialog", "aria-modal": "true" },
        el("div", { class: "vl-title" }, "Link aus einer nicht vertrauenswürdigen Mail"),
        el("div", { class: "vl-line" }, "Dieser Link führt wirklich zu:"),
        el("div", { class: "vl-host" }, host || "(unbekanntes Ziel)"),
        el("div", { class: "vl-url" }, href),
        shown && el("div", { class: "vl-line vl-strong" },
          `⚠ Der Linktext zeigt „${shown}“, das Ziel ist aber „${host}“. Das ist ein typisches Phishing-Merkmal!`),
        el("div", { class: "vl-line vl-small" }, "Öffnen Sie den Link nur, wenn Sie die Zieladresse genau kennen. Geben Sie niemals Passwörter oder Bankdaten nach einem Klick aus einer Mail ein."),
        el("div", { class: "vl-actions" },
          cancel,
          openable && el("button", {
            type: "button", class: "vl-btn vl-btn-danger",
            onclick: async () => { closeOverlay(); await send({ type: "vl-open-link", url: href }); }
          }, "Link trotzdem öffnen"),
          current && current.address && !current.blocked && el("span", { class: "vl-spacer" }),
          current && current.address && !current.blocked && el("button", {
            type: "button", class: "vl-btn vl-btn-block",
            onclick: () => { closeOverlay(); block([current.address]); }
          }, "⛔ Absender sperren")
        )
      )
    );
    (document.body || document.documentElement).append(overlay);
    cancel.focus();
  }

  function onLinkActivate(event) {
    if (!guardActive) return;
    if (event.type === "click" && event.button !== 0) return;
    if (event.type === "auxclick" && event.button !== 1) return;
    const target = event.target instanceof Element ? event.target : event.target && event.target.parentElement;
    if (!target || target.closest("#vl-overlay, #vl-banner")) return;
    const a = target.closest("a[href], area[href]");
    if (!a) return;
    const raw = a.getAttribute("href") || "";
    if (raw.startsWith("#")) return;
    const href = a.href;
    if (/^mailto:/i.test(href)) return; // öffnet nur ein Verfassen-Fenster
    event.preventDefault();
    event.stopImmediatePropagation();
    showOverlay(href, a.textContent);
  }

  document.addEventListener("click", onLinkActivate, true);
  document.addEventListener("auxclick", onLinkActivate, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeOverlay(); }, true);

  api.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "vl-status") render(msg.status);
  });

  refresh();
})();

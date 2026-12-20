'use strict';
/* Mein Haushaltsbuch – alle Daten bleiben auf diesem Gerät (localStorage). */

const SCHLUESSEL = 'haushaltsbuch.daten.v1';
const APP_VERSION = 'Version 4';
const KATS = [
  { n: 'Lebensmittel', e: '🛒', f: '#2e7d32' },
  { n: 'Getränke', e: '🥤', f: '#00838f' },
  { n: 'Sweets', e: '🍬', f: '#d81b60' },
  { n: 'Wohnen', e: '🏠', f: '#1565c0' },
  { n: 'Auto', e: '🚗', f: '#e65100' },
  { n: 'Freizeit', e: '🎈', f: '#8e24aa' },
  { n: 'Gesundheit', e: '💊', f: '#c62828' },
  { n: 'Sonstiges', e: '📦', f: '#546e7a' }
];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MON_KURZ = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const TITEL = { eintrag: 'Neuer Eintrag', monat: 'Monatsübersicht', verlauf: 'Verlauf & Inflation', budget: 'Monatsbudget', mehr: 'Mehr' };

/* ---------- Hilfsfunktionen ---------- */
const fmtEur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const fmtEur0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const fmtPct = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const eur = (c) => fmtEur.format(c / 100);
const esc = (t) => String(t).replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
const zweistellig = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + zweistellig(d.getMonth() + 1) + '-' + zweistellig(d.getDate());
const heute = () => iso(new Date());
const aktMonat = () => heute().slice(0, 7);
function monatVerschieben(m, delta) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + delta, 1);
  return d.getFullYear() + '-' + zweistellig(d.getMonth() + 1);
}
const monatsname = (m) => { const [y, mo] = m.split('-').map(Number); return MONATE[mo - 1] + ' ' + y; };
const datumDE = (s) => { const [y, m, d] = s.split('-'); return d + '.' + m + '.' + y; };
const centsText = (c) => (c / 100).toFixed(2).replace('.', ',');
const katInfo = (n) => KATS.find((k) => k.n === n);

function parseBetrag(s) {
  s = String(s).replace(/[€\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const c = Math.round(parseFloat(s) * 100);
  return Number.isFinite(c) && c <= 100000000000 ? c : null;
}

function prozent(neu, alt) { return alt > 0 ? ((neu - alt) / alt) * 100 : null; }
function pctText(p) {
  if (p === null) return '–';
  const r = Math.round(p * 10) / 10;
  return (r > 0 ? '+' : r < 0 ? '−' : '') + fmtPct.format(Math.abs(r)) + ' %';
}
function pctSpan(p) {
  if (p === null) return '<span class="gleich">–</span>';
  const r = Math.round(p * 10) / 10;
  const kl = r > 0 ? 'hoch' : r < 0 ? 'runter' : 'gleich';
  const pfeil = r > 0 ? '▲ ' : r < 0 ? '▼ ' : '';
  return `<span class="${kl}">${pfeil}${pctText(p)}</span>`;
}

/* ---------- Daten ---------- */
function laden() {
  try {
    const r = JSON.parse(localStorage.getItem(SCHLUESSEL));
    if (r && Array.isArray(r.eintraege)) return { eintraege: r.eintraege, budgets: budgetsUmwandeln(r.budgets) };
  } catch (e) { /* leer starten */ }
  return { eintraege: [], budgets: {} };
}
/* Budgets: je Kategorie eine Liste [{ab:'JJJJ-MM', betrag:Cent}]. Altes Format (eine Zahl) gilt für alle Monate. */
function budgetsUmwandeln(b) {
  const neu = {};
  KATS.forEach((k) => {
    const v = b && b[k.n];
    if (Number.isInteger(v) && v > 0) neu[k.n] = [{ ab: '0000-00', betrag: v }];
    else if (Array.isArray(v)) {
      const liste = v.filter((x) => x && /^\d{4}-\d{2}$/.test(x.ab) && Number.isInteger(x.betrag) && x.betrag >= 0)
        .map((x) => ({ ab: x.ab, betrag: x.betrag })).sort((p, q) => p.ab.localeCompare(q.ab));
      if (liste.length) neu[k.n] = liste;
    }
  });
  return neu;
}
function budgetFuer(kat, m) {
  const liste = daten.budgets[kat] || [];
  let b = 0;
  liste.forEach((x) => { if (x.ab <= m) b = x.betrag; });
  return b;
}
function budgetSetzen(kat, m, c) {
  const liste = (daten.budgets[kat] || []).filter((x) => x.ab !== m);
  liste.push({ ab: m, betrag: c });
  liste.sort((p, q) => p.ab.localeCompare(q.ab));
  daten.budgets[kat] = liste;
}
let daten = laden();
function speichern() {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(daten)); return true; }
  catch (e) { meldung('Speichern hat nicht geklappt. Ist der Speicher voll?', true); return false; }
}
const summeMonat = (typ, m, kat) => daten.eintraege
  .filter((e) => e.typ === typ && e.datum.slice(0, 7) === m && (!kat || e.kategorie === kat))
  .reduce((s, e) => s + e.betrag, 0);
const ausgaben = (m, kat) => summeMonat('ausgabe', m, kat);
const einnahmen = (m) => summeMonat('einnahme', m);

/* ---------- Zustand ---------- */
let ansicht = 'eintrag';
let monat = aktMonat();
let verlaufKat = 'Alle';
const neuesFormular = (typ) => ({ id: null, typ: typ || 'ausgabe', betrag: '', datum: heute(), kategorie: 'Lebensmittel', notiz: '' });
let form = neuesFormular();

/* ---------- Meldungen ---------- */
let meldungsTimer = null;
function meldung(text, fehler, sekunden) {
  const h = document.getElementById('hinweis');
  h.textContent = text;
  h.className = 'zeigen' + (fehler ? ' fehler' : '');
  clearTimeout(meldungsTimer);
  meldungsTimer = setTimeout(() => { h.className = ''; }, (sekunden || (fehler ? 7 : 4)) * 1000);
}

/* ---------- Budget ---------- */
function budgetStatus(kat, m) {
  const b = budgetFuer(kat, m);
  const s = ausgaben(m, kat);
  if (!b) return { stufe: 'kein', p: 0, s, b, text: 'Kein Budget festgelegt. Ausgegeben: ' + eur(s) };
  const p = (s / b) * 100;
  const pr = Math.round(p);
  if (s > b) return { stufe: 'rot', p, s, b, text: `⚠️ Überschritten! ${eur(s)} von ${eur(b)} (${pr} %), ${eur(s - b)} zu viel` };
  if (p >= 80) return { stufe: 'gelb', p, s, b, text: `⚠️ Achtung: ${eur(s)} von ${eur(b)} (${pr} %), noch ${eur(b - s)} frei` };
  return { stufe: 'gruen', p, s, b, text: `✓ ${eur(s)} von ${eur(b)} (${pr} %), noch ${eur(b - s)} frei` };
}
function warnungen(m) {
  return KATS.map((k) => ({ k, st: budgetStatus(k.n, m) })).filter((x) => x.st.stufe === 'rot' || x.st.stufe === 'gelb');
}
function warnHTML(m) {
  return warnungen(m).map((x) => `<div class="warn ${x.st.stufe}" role="alert">${x.k.e} ${esc(x.k.n)}: ${esc(x.st.text)}</div>`).join('');
}
function balkenHTML(st) {
  const kl = st.stufe === 'kein' ? 'gruen' : st.stufe;
  return `<div class="balken" aria-hidden="true"><div class="fuell ${kl}" style="width:${st.b ? Math.min(st.p, 100) : 0}%"></div></div>`;
}

/* ---------- Ansichten ---------- */
function monatsLeiste() {
  return `<div class="monatsleiste">
    <button data-a="mzurueck" aria-label="Voriger Monat">‹</button>
    <div class="monatsname">${monatsname(monat)}</div>
    <button data-a="mvor" aria-label="Nächster Monat" ${monat >= aktMonat() ? 'disabled' : ''}>›</button>
  </div>`;
}

function viewEintrag() {
  const bearb = form.id !== null;
  const letzte = daten.eintraege.slice().sort((a, b) => b.datum.localeCompare(a.datum) || b.id.localeCompare(a.id)).slice(0, 15);
  const liste = letzte.map((e) => {
    const k = katInfo(e.kategorie);
    const name = e.typ === 'einnahme' ? '💰 Einnahme' : (k ? k.e + ' ' : '') + esc(e.kategorie);
    const note = e.notiz ? ' · ' + esc(e.notiz) : '';
    return `<button data-a="bearbeiten" data-id="${esc(e.id)}"><span class="l">${datumDE(e.datum)}<br>${name}${note}</span><span class="r ${e.typ === 'einnahme' ? 'plus' : 'minus'}">${e.typ === 'einnahme' ? '+' : '−'}${eur(e.betrag)}</span></button>`;
  }).join('');
  return `
    ${bearb ? '<div class="warn gelb">✏️ Du änderst gerade einen Eintrag.</div>' : warnHTML(aktMonat())}
    <div class="zwei">
      <button data-a="typ" data-w="ausgabe" class="${form.typ === 'ausgabe' ? 'an' : ''}">➖ Ausgabe</button>
      <button data-a="typ" data-w="einnahme" class="${form.typ === 'einnahme' ? 'an' : ''}">➕ Einnahme</button>
    </div>
    <label for="betrag">Betrag in Euro</label>
    <input id="betrag" inputmode="decimal" autocomplete="off" placeholder="z. B. 12,50" value="${esc(form.betrag)}">
    <label for="datum">Datum</label>
    <input id="datum" type="date" value="${esc(form.datum)}">
    ${form.typ === 'ausgabe' ? `
      <div class="beschriftung">Kategorie</div>
      <div class="raster">${KATS.map((k) => `<button data-a="kat" data-w="${k.n}" class="${form.kategorie === k.n ? 'an' : ''}">${k.e} ${k.n}</button>`).join('')}</div>` : ''}
    <label for="notiz">Notiz (kurz, darf leer bleiben)</label>
    <input id="notiz" maxlength="80" autocomplete="off" placeholder="z. B. Wocheneinkauf" value="${esc(form.notiz)}">
    <button class="haupt" data-a="speichern">${bearb ? 'Änderung speichern' : 'Speichern'}</button>
    ${bearb ? '<button class="zweit" data-a="abbrechen">Abbrechen</button><button class="gefahr" data-a="loeschen">🗑 Diesen Eintrag löschen</button>' : ''}
    <h2>Zuletzt eingetragen</h2>
    ${letzte.length ? '<p class="info">Zum Ändern oder Löschen einfach antippen.</p><div class="liste">' + liste + '</div>' : '<p class="info">Noch nichts eingetragen.</p>'}`;
}

function viewMonat() {
  const a = ausgaben(monat), ein = einnahmen(monat), saldo = ein - a;
  const zeilen = KATS.map((k) => ({ k, s: ausgaben(monat, k.n) }));
  const max = Math.max(...zeilen.map((z) => z.s), 1);
  const balken = zeilen.map((z) => `
    <div class="zeile">
      <div class="kopf"><span>${z.k.e} ${z.k.n}</span><span>${eur(z.s)}</span></div>
      <div class="balken" aria-hidden="true"><div class="fuell" style="width:${(z.s / max) * 100}%;background:${z.k.f}"></div></div>
      <div class="klein">${a ? fmtEur0.format(Math.round((z.s / a) * 100)) + ' % der Ausgaben' : 'keine Ausgaben'}</div>
    </div>`).join('');
  return `${monatsLeiste()}${warnHTML(monat)}
    <div class="karte summen">
      <div class="summe"><span>Einnahmen</span><b class="plus">+${eur(ein)}</b></div>
      <div class="summe"><span>Ausgaben</span><b class="minus">−${eur(a)}</b></div>
      <div class="summe"><span>Übrig</span><b class="${saldo < 0 ? 'minus' : 'plus'}">${saldo < 0 ? '−' : ''}${eur(Math.abs(saldo))}</b></div>
    </div>
    <h2>Ausgaben nach Kategorie</h2>
    <div class="karte">${a ? balken : '<p>In diesem Monat gibt es noch keine Ausgaben.</p>'}</div>`;
}

function niceMax(euro) {
  if (euro <= 0) return 100;
  const mag = Math.pow(10, Math.floor(Math.log10(euro)));
  return [1, 2, 2.5, 5, 10].map((f) => f * mag).find((v) => v >= euro);
}
function liniendiagramm(werte, monate, farbe) {
  const W = 360, H = 230, l = 52, r = 16, t = 28, b = 36;
  const maxE = niceMax(Math.max(...werte, 0) / 100);
  const n = werte.length;
  const x = (i) => l + (i * (W - l - r)) / (n - 1);
  const y = (c) => t + (H - t - b) * (1 - c / 100 / maxE);
  let svg = `<svg class="diagramm" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf der letzten ${n} Monate">`;
  [0, 0.5, 1].forEach((f) => {
    const yy = t + (H - t - b) * (1 - f);
    svg += `<line x1="${l}" x2="${W - r}" y1="${yy}" y2="${yy}" stroke="#d4d0c4" stroke-width="1"/>`;
    svg += `<text x="${l - 6}" y="${yy + 4}" text-anchor="end" font-size="12" fill="#4a4a4a">${fmtEur0.format(maxE * f)} €</text>`;
  });
  svg += `<polyline fill="none" stroke="${farbe}" stroke-width="3.5" stroke-linejoin="round" points="${werte.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>`;
  werte.forEach((v, i) => {
    svg += `<circle cx="${x(i)}" cy="${y(v)}" r="${i === n - 1 ? 6 : 4.5}" fill="${farbe}" stroke="#fff" stroke-width="1.5"/>`;
    svg += `<text x="${x(i)}" y="${H - 14}" text-anchor="middle" font-size="12" fill="#4a4a4a">${MON_KURZ[Number(monate[i].slice(5)) - 1]}</text>`;
  });
  svg += `<text x="${x(n - 1)}" y="${y(werte[n - 1]) - 11}" text-anchor="end" font-size="13" font-weight="700" fill="#1a1a1a">${eur(werte[n - 1])}</text>`;
  return svg + '</svg>';
}

function inflation(m, kat) {
  const neu = [0, 1, 2].map((i) => monatVerschieben(m, -i));
  const alt = neu.map((x) => monatVerschieben(x, -12));
  const sum = (liste) => liste.reduce((s, x) => s + ausgaben(x, kat), 0);
  const sn = sum(neu), sa = sum(alt);
  return { sn, sa, p: prozent(sn, sa) };
}

function viewVerlauf() {
  const monate = []; for (let i = 11; i >= 0; i--) monate.push(monatVerschieben(monat, -i));
  const alle = verlaufKat === 'Alle';
  const werte = monate.map((m) => ausgaben(m, alle ? null : verlaufKat));
  const farbe = alle ? '#1b6b3a' : katInfo(verlaufKat).f;
  const hatDaten = werte.some((v) => v > 0);
  const tabelle = monate.map((m, i) => ({ m, v: werte[i], p: i > 0 ? prozent(werte[i], werte[i - 1]) : null })).reverse()
    .map((z) => `<tr><td>${MON_KURZ[Number(z.m.slice(5)) - 1]} ${z.m.slice(0, 4)}</td><td>${eur(z.v)}</td><td>${pctSpan(z.p)}</td></tr>`).join('');
  const inf = inflation(monat, null);
  const von = monatVerschieben(monat, -2);
  const infZeilen = KATS.map((k) => ({ k, i: inflation(monat, k.n) })).map((z) =>
    `<tr><td>${z.k.e} ${z.k.n}<div class="klein">${eur(z.i.sa)} → ${eur(z.i.sn)}</div></td><td>${pctSpan(z.i.p)}</td></tr>`).join('');
  return `${monatsLeiste()}
    <div class="beschriftung">Welche Kategorie?</div>
    <div class="raster">
      <button data-a="vkat" data-w="Alle" class="${alle ? 'an' : ''}">📊 Alle Ausgaben</button>
      ${KATS.map((k) => `<button data-a="vkat" data-w="${k.n}" class="${verlaufKat === k.n ? 'an' : ''}">${k.e} ${k.n}</button>`).join('')}
    </div>
    <h2>Ausgaben pro Monat: ${alle ? 'alle' : esc(verlaufKat)}</h2>
    ${hatDaten ? liniendiagramm(werte, monate, farbe) : '<div class="karte">In diesen 12 Monaten gibt es hier noch keine Ausgaben.</div>'}
    <h2>Veränderung zum Vormonat</h2>
    <div class="karte"><table><tr><th>Monat</th><th>Ausgaben</th><th>Änderung</th></tr>${tabelle}</table></div>
    <h2>Meine persönliche Inflation</h2>
    <div class="karte">
      ${inf.p === null
        ? `<p>Dafür brauche ich deine Ausgaben von vor einem Jahr (${MON_KURZ[Number(monatVerschieben(von, -12).slice(5)) - 1]}–${MON_KURZ[Number(monatVerschieben(monat, -12).slice(5)) - 1]} ${monatVerschieben(monat, -12).slice(0, 4)}). Sobald du ein Jahr lang eingetragen hast, erscheint hier deine Zahl.</p>`
        : `<div class="gross-zahl">${pctSpan(inf.p)}</div>
           <p>Deine Ausgaben der letzten 3 Monate (${monatsname(von)} bis ${monatsname(monat)}) im Vergleich zu denselben 3 Monaten ein Jahr davor: <b>${eur(inf.sa)}</b> → <b>${eur(inf.sn)}</b>.</p>
           <table><tr><th>Kategorie (Vorjahr → jetzt)</th><th>Änderung</th></tr>${infZeilen}</table>`}
      <p class="klein">Hinweis: Das ist die Veränderung dessen, was du ausgegeben hast. Sie steigt also auch, wenn du mehr gekauft hast, nicht nur, wenn alles teurer wurde.</p>
    </div>`;
}

function viewBudget() {
  const zeilen = KATS.map((k, i) => {
    const b = budgetFuer(k.n, monat);
    return `<div class="karte">
      <div class="kopf"><b>${k.e} ${k.n}</b></div>
      <label for="b${i}">Budget pro Monat in Euro (leer = keins)</label>
      <input id="b${i}" data-budget="${k.n}" inputmode="decimal" autocomplete="off" placeholder="z. B. 300" value="${b ? centsText(b) : ''}">
      <div class="zeile" id="bs${i}">${budgetZeileInnen(k.n)}</div>
    </div>`;
  }).join('');
  return `${monatsLeiste()}
    <p class="info">Ab 80 % vom Budget gibt es eine gelbe Warnung, darüber eine rote.</p>
    <p class="info"><b>Wichtig:</b> Wenn du ein Budget änderst, gilt es ab dem oben gewählten Monat (${monatsname(monat)}) und für alle späteren Monate. Frühere Monate behalten ihr altes Budget.</p>
    ${warnHTML(monat)}${zeilen}`;
}
function budgetZeileInnen(kat) {
  const st = budgetStatus(kat, monat);
  return `${balkenHTML(st)}<div class="status ${st.stufe}">${esc(st.text)}</div>`;
}

function viewMehr() {
  return `
    <h2>Als Tabelle speichern</h2>
    <p class="info">Die Datei lässt sich in LibreOffice, Excel und ähnlichen Programmen öffnen.</p>
    <button class="zweit" data-a="csvEintraege">📄 Alle Einträge (Tabelle)</button>
    <button class="zweit" data-a="csvMonate">📊 Monatsübersicht je Kategorie (Tabelle)</button>
    <h2>Sicherung</h2>
    <p class="info">Deine Einträge liegen nur auf diesem Gerät. Löschst du die Browser-Daten oder das Handy geht kaputt, sind sie weg. Mach deshalb ab und zu eine Sicherung.</p>
    <button class="zweit" data-a="sicherung">💾 Sicherung speichern</button>
    <label class="knopf" for="datei">📂 Sicherung einspielen (ersetzt alles)</label>
    <input id="datei" type="file" accept=".json,application/json" style="position:absolute;left:-9999px" tabindex="-1">
    <h2>Mit dem anderen Handy abgleichen</h2>
    <p class="info">1. Auf beiden Handys „Sicherung speichern“ und die Datei dem anderen schicken. 2. Die erhaltene Datei hier „Zusammenführen“. Es kommen nur neue Einträge dazu, nichts wird ersetzt oder gelöscht. Änderungen und gelöschte Einträge werden nicht übertragen.</p>
    <label class="knopf" for="datei2">🔗 Zusammenführen (Datei vom anderen Handy)</label>
    <input id="datei2" type="file" accept=".json,application/json" style="position:absolute;left:-9999px" tabindex="-1">
    <h2>Über diese App</h2>
    <div class="karte klein">
      ${daten.eintraege.length} Einträge gespeichert. ${APP_VERSION}.<br>
      Kein Konto, keine Anmeldung. Nichts wird ins Internet geschickt. Die App funktioniert auch ohne Internet.
    </div>`;
}

const ANSICHTEN = { eintrag: viewEintrag, monat: viewMonat, verlauf: viewVerlauf, budget: viewBudget, mehr: viewMehr };

function render(nachOben) {
  document.getElementById('titel').textContent = ansicht === 'eintrag' && form.id !== null ? 'Eintrag ändern' : TITEL[ansicht];
  document.getElementById('inhalt').innerHTML = ANSICHTEN[ansicht]();
  document.querySelectorAll('#leiste button').forEach((b) => {
    if (b.dataset.w === ansicht) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (nachOben) window.scrollTo(0, 0);
}

/* ---------- Export ---------- */
function csvZelle(t) {
  t = String(t);
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}
const zahlCsv = (c) => (c / 100).toFixed(2).replace('.', ',');

function csvEintraege() {
  const zeilen = ['Datum;Art;Kategorie;Betrag in Euro;Notiz'];
  daten.eintraege.slice().sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id)).forEach((e) => {
    zeilen.push([datumDE(e.datum), e.typ === 'einnahme' ? 'Einnahme' : 'Ausgabe', e.kategorie,
      zahlCsv(e.typ === 'einnahme' ? e.betrag : -e.betrag), csvZelle(e.notiz)].join(';'));
  });
  return zeilen.join('\r\n');
}
function csvMonate() {
  const zeilen = ['Monat;' + KATS.map((k) => k.n).join(';') + ';Ausgaben gesamt;Einnahmen;Übrig'];
  if (daten.eintraege.length) {
    const alle = daten.eintraege.map((e) => e.datum.slice(0, 7)).sort();
    for (let m = alle[0]; m <= alle[alle.length - 1]; m = monatVerschieben(m, 1)) {
      const a = ausgaben(m), ein = einnahmen(m);
      zeilen.push([monatsname(m), ...KATS.map((k) => zahlCsv(ausgaben(m, k.n))), zahlCsv(a), zahlCsv(ein), zahlCsv(ein - a)].join(';'));
    }
  }
  return zeilen.join('\r\n');
}

async function dateiAusgeben(name, text, typ, mitBom) {
  const blob = new Blob([(mitBom ? '\ufeff' : '') + text], { type: typ + ';charset=utf-8' });
  const datei = new File([blob], name, { type: blob.type });
  if (window.matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [datei] })) {
    try { await navigator.share({ files: [datei], title: name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  meldung('Gespeichert als „' + name + '“ (meist im Ordner „Downloads“).', false, 8);
}

function eintraegeBereinigen(liste) {
  return liste.filter((e) => e && (e.typ === 'ausgabe' || e.typ === 'einnahme') && Number.isInteger(e.betrag) && e.betrag > 0
    && typeof e.datum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.datum) && typeof e.id === 'string')
    .map((e) => ({ id: e.id, typ: e.typ, betrag: e.betrag, datum: e.datum,
      kategorie: e.typ === 'einnahme' ? 'Einnahme' : (katInfo(e.kategorie) ? e.kategorie : 'Sonstiges'),
      notiz: typeof e.notiz === 'string' ? e.notiz.slice(0, 200) : '' }));
}

/* Zusammenführen: nur Einträge mit unbekannter Nummer kommen dazu. Nichts wird ersetzt oder gelöscht. */
function zusammenfuehren(text) {
  const j = JSON.parse(text);
  if (!j || !Array.isArray(j.eintraege)) throw new Error('Format');
  const gut = eintraegeBereinigen(j.eintraege);
  const bekannt = new Set(daten.eintraege.map((e) => e.id));
  const neu = [];
  gut.forEach((e) => { if (!bekannt.has(e.id)) { bekannt.add(e.id); neu.push(e); } });
  const schon = gut.length - neu.length;
  if (!neu.length) { meldung(`Nichts Neues: alle ${gut.length} Einträge aus der Datei sind schon da.`, false, 7); return; }
  if (!confirm(`In der Datei sind ${neu.length} neue Einträge und ${schon} schon vorhandene. Die neuen jetzt hinzufügen? Deine bisherigen Einträge bleiben unverändert.`)) return;
  daten.eintraege = daten.eintraege.concat(neu);
  if (speichern()) { render(); meldung(`${neu.length} Einträge hinzugefügt ✓`, false, 6); }
}

function sicherungEinspielen(text) {
  const j = JSON.parse(text);
  if (!j || !Array.isArray(j.eintraege)) throw new Error('Format');
  const gut = eintraegeBereinigen(j.eintraege);
  const budgets = budgetsUmwandeln(j.budgets);
  if (!confirm(`Die Sicherung enthält ${gut.length} Einträge. Deine jetzigen Daten werden dadurch ersetzt. Wirklich einspielen?`)) return;
  daten = { eintraege: gut, budgets };
  if (speichern()) { render(); meldung('Sicherung eingespielt ✓'); }
}

/* ---------- Bedienung ---------- */
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-a]');
  if (!t) return;
  const w = t.dataset.w;
  switch (t.dataset.a) {
    case 'nav': ansicht = w; render(true); break;
    case 'typ': form.typ = w; render(); break;
    case 'kat': form.kategorie = w; render(); break;
    case 'vkat': verlaufKat = w; render(); break;
    case 'mzurueck': monat = monatVerschieben(monat, -1); render(); break;
    case 'mvor': if (monat < aktMonat()) { monat = monatVerschieben(monat, 1); render(); } break;
    case 'abbrechen': form = neuesFormular(); render(true); break;
    case 'bearbeiten': {
      const e = daten.eintraege.find((x) => x.id === t.dataset.id);
      if (!e) break;
      form = { id: e.id, typ: e.typ, betrag: centsText(e.betrag), datum: e.datum, kategorie: katInfo(e.kategorie) ? e.kategorie : 'Sonstiges', notiz: e.notiz };
      render(true); break;
    }
    case 'loeschen':
      if (form.id && confirm('Diesen Eintrag wirklich löschen?')) {
        daten.eintraege = daten.eintraege.filter((x) => x.id !== form.id);
        speichern(); form = neuesFormular(); render(true); meldung('Eintrag gelöscht.');
      }
      break;
    case 'speichern': eintragSpeichern(); break;
    case 'csvEintraege': dateiAusgeben(heute() + '_Haushaltsbuch-Eintraege_v1.csv', csvEintraege(), 'text/csv', true); break;
    case 'csvMonate': dateiAusgeben(heute() + '_Haushaltsbuch-Monate_v1.csv', csvMonate(), 'text/csv', true); break;
    case 'sicherung': dateiAusgeben(heute() + '_Haushaltsbuch-Sicherung_v1.json', JSON.stringify(daten), 'application/json', false); break;
  }
});

function eintragSpeichern() {
  const c = parseBetrag(form.betrag);
  if (c === null || c <= 0) {
    meldung('Bitte einen Betrag eingeben, z. B. 12,50', true);
    document.getElementById('betrag').focus();
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.datum)) { meldung('Bitte ein Datum auswählen.', true); return; }
  const e = {
    id: form.id || 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    typ: form.typ, betrag: c, datum: form.datum,
    kategorie: form.typ === 'ausgabe' ? form.kategorie : 'Einnahme',
    notiz: form.notiz.trim()
  };
  const pos = daten.eintraege.findIndex((x) => x.id === e.id);
  if (pos >= 0) daten.eintraege[pos] = e; else daten.eintraege.push(e);
  if (!speichern()) return;
  let zusatz = '';
  if (e.typ === 'ausgabe') {
    const st = budgetStatus(e.kategorie, e.datum.slice(0, 7));
    if (st.stufe === 'rot') zusatz = ` ⚠️ Das Budget „${e.kategorie}“ ist überschritten!`;
    else if (st.stufe === 'gelb') zusatz = ` ⚠️ Achtung: Budget „${e.kategorie}“ zu ${Math.round(st.p)} % verbraucht.`;
  }
  form = neuesFormular(e.typ);
  render(true);
  meldung('Gespeichert ✓' + zusatz, false, zusatz ? 8 : 4);
}

document.addEventListener('input', (ev) => {
  const id = ev.target.id;
  if (id === 'betrag' || id === 'datum' || id === 'notiz') form[id] = ev.target.value;
});

document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.dataset && t.dataset.budget) {
    const leer = t.value.trim() === '';
    const c = leer ? 0 : parseBetrag(t.value);
    if (c === null) { meldung('Bitte eine Zahl eingeben, z. B. 300', true); return; }
    if (c === budgetFuer(t.dataset.budget, monat)) { t.value = c ? centsText(c) : ''; return; }
    budgetSetzen(t.dataset.budget, monat, c);
    speichern();
    meldung('Budget gilt ab ' + monatsname(monat) + ' ✓');
    t.value = c ? centsText(c) : '';
    const i = KATS.findIndex((k) => k.n === t.dataset.budget);
    document.getElementById('bs' + i).innerHTML = budgetZeileInnen(t.dataset.budget);
    const leiste = document.querySelectorAll('#inhalt .warn');
    leiste.forEach((x) => x.remove());
    document.getElementById('inhalt').querySelector('.info').insertAdjacentHTML('afterend', warnHTML(monat));
  } else if (t.id === 'datei') {
    const f = t.files && t.files[0];
    if (!f) return;
    try { sicherungEinspielen(await f.text()); }
    catch (e) { meldung('Diese Datei ist keine gültige Sicherung.', true); }
    t.value = '';
  } else if (t.id === 'datei2') {
    const f = t.files && t.files[0];
    if (!f) return;
    try { zusammenfuehren(await f.text()); }
    catch (e) { meldung('Diese Datei ist keine gültige Sicherung.', true); }
    t.value = '';
  }
});

/* ---------- Start ---------- */
render();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

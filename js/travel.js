/* Rechtsschule, Heimatort, Reise-Status (Seferîlik) und Kerâhet-Zeiten.
   Grenzwerte: bei einer Spanne in den Quellen wird jeweils der Höchstwert verwendet.
   Gemessen wird die Luftlinie zwischen Heimatort und aktuellem Ort. */
const MADHABS = {
  // km: Mindestentfernung · stay: Aufenthaltsgrenze · jam: Zusammenlegen ('no' | 'road' | 'yes') · qasr: Stellenwert des Kürzens
  hanafi: { km: 90, stay: 15, count: 'intent', jam: 'no', qasr: 'wajib' },
  maliki: { km: 89, stay: 4, count: 'full', jam: 'road', qasr: 'sunna' },
  shafii: { km: 89, stay: 4, count: 'full', jam: 'yes', qasr: 'rukhsa' },
  hanbali: { km: 89, stay: 4, count: 'incl', jam: 'yes', qasr: 'rukhsa' },
};
const MADHAB_KEYS = Object.keys(MADHABS);
const TRAVEL_MAYBE_KM = 70; // ab hier Hinweis: über die Straße evtl. schon Reise
const KERAHAT = { sunrise: 50, noon: 10, sunset: 50 }; // Minuten (Höchstwerte der Spannen)

const madhab = () => MADHABS[S.madhab] ? S.madhab : null;
const madhabName = k => t('mz_' + k);
const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5);

/* Reise-Status für einen Tag */
function travelState(key = todayKey()) {
  const m = madhab(); if (!m || !S.home) return null;
  const R = MADHABS[m], here = locFor(key), d = kmBetween(S.home, here);
  const st = { m, R, d, here, status: d >= R.km ? 'far' : d >= TRAVEL_MAYBE_KM ? 'maybe' : 'home' };
  const tr = (S.trips || []).find(x => x.from <= key && key <= x.to);
  if (st.status === 'far' && tr) {
    st.trip = tr;
    st.stayDays = daysBetween(tr.from, tr.to) + 1;          // Tage inkl. An- und Abreisetag
    st.daysLeft = daysBetween(key, tr.to) + 1;
    if (R.count === 'intent') st.resident = st.stayDays >= R.stay;            // Hanafi: Absicht ≥ 15 Tage
    else if (R.count === 'full') st.resident = st.stayDays - 2 >= R.stay;     // Maliki/Schafii: volle Tage ohne An-/Abreise
    else st.resident = st.stayDays * 5 > 21;                                  // Hanbali: mehr als 21 Gebete inkl. An-/Abreise (ungefähr)
  }
  st.seferi = st.status === 'far' && !st.resident;
  return st;
}
const isSeferi = (key = todayKey()) => { const s = travelState(key); return !!(s && s.seferi); };

/* Kerâhet-Zeiten (Hanafi): nach Sonnenaufgang, vor dem Zenit, vor Sonnenuntergang */
function kerahatFor(key) {
  if (madhab() !== 'hanafi') return [];
  const T = getTimes(key), L = locFor(key), mins = x => x * 60000;
  const dAdj = (METHODS[effMethod(L)].make().methodAdjustments || {}).dhuhr || 0; // Sicherheitsminuten der Öğle-Zeit
  return [
    { k: 'kSunrise', from: T.sunrise, to: new Date(+T.sunrise + mins(KERAHAT.sunrise)) },
    { k: 'kNoon', from: new Date(+T.dhuhr - mins(KERAHAT.noon + dAdj)), to: T.dhuhr },
    { k: 'kSunset', from: new Date(+T.maghrib - mins(KERAHAT.sunset)), to: T.maghrib },
  ];
}
function kerahatNow(now = new Date()) { return kerahatFor(keyOf(now)).find(x => now >= x.from && now < x.to) || null; }

/* Kerâhet-Info: kleines ⓘ statt eigener Zeilen – öffnet ein kleines Fenster im App-Design */
function kInfoBtn(key, cls = '') { return `<button class="ki-btn ${cls}" data-kinfo="${key}" aria-label="${esc(t('kerahatTitle'))}">i</button>`; }
let kPop = null;
function closeKPop() { if (!kPop) return; const p = kPop; kPop = null; p.classList.remove('show'); setTimeout(() => p.remove(), 200); }
function openKPop(btn) {
  if (kPop) { const same = kPop.dataset.for === btn.dataset.kinfo; closeKPop(); if (same) return; }
  const key = btn.dataset.kinfo, KR = kerahatFor(key), tz = locFor(key).tz, now = new Date();
  const act = KR.find(x => now >= x.from && now < x.to);
  const rows = KR.map(x => `<div class="kp-r ${x === act ? 'act' : ''}"><span>${t(x.k)}</span><b>${fmtTime(x.from, tz)}–${fmtTime(x.to, tz)}</b></div>`).join('');
  const p = document.createElement('div'); p.className = 'kpop'; p.dataset.for = key;
  p.innerHTML = `<div class="kp-t">${t('kerahatTitle')}</div>${act ? `<div class="kp-now">${t('kerahatNow')} · ${t('kerahatUntil', { t: fmtTime(act.to, tz) })}</div>` : ''}
    ${rows}<p>${t('kTip')}</p>${act && act.k === 'kSunset' ? `<p>${t('kerahatAsrOk')}</p>` : ''}<button class="kp-more" data-trrules>${t('trRules')} ›</button>`;
  document.body.append(p);
  const r = btn.getBoundingClientRect(), W = Math.min(300, innerWidth - 24);
  p.style.width = W + 'px';
  p.style.left = Math.max(12, Math.min(innerWidth - W - 12, r.left + r.width / 2 - W / 2)) + 'px';
  const h = p.offsetHeight, below = r.bottom + 8 + h < innerHeight - 90;
  p.style.top = (below ? r.bottom + 8 : Math.max(12, r.top - 8 - h)) + 'px';
  requestAnimationFrame(() => p.classList.add('show'));
  kPop = p;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-kinfo]');
  if (b) { e.stopPropagation(); openKPop(b); return; }
  if (kPop && !e.target.closest('.kpop')) closeKPop();
  else if (kPop && e.target.closest('[data-trrules]')) closeKPop();
}, true);
addEventListener('scroll', closeKPop, { passive: true, capture: true });

/* ---------- Karte „Reise-Status“ (Start + Gebet) ---------- */
function travelCard(compact) {
  const s = travelState();
  if (!s || s.status === 'home') return '';
  const R = s.R, km = fmtNum(Math.round(s.d));
  let title, lines = [];
  if (s.status === 'maybe') {
    title = t('trMaybe');
    lines.push(t('trMaybeT', { km: R.km }));
  } else if (s.resident) {
    title = t('trResident');
    lines.push(t('trResidentT_' + R.count, { n: s.stayDays, s: R.stay }));
  } else {
    title = t('trSeferi');
    lines.push(`<b>${t('trQasr')}</b> · ${t('trQasr_' + R.qasr)}`);
    lines.push(t('trJam_' + R.jam));
    lines.push(s.trip ? t('trLeft', { n: s.daysLeft, d: fmtDate(fromKey(s.trip.to), { day: 'numeric', month: 'long' }) }) + ' ' + t('trStay_' + R.count, { s: R.stay }) : t('trStay_' + R.count, { s: R.stay }));
  }
  return `<div class="card travel ${s.seferi ? 'on' : ''}">
    <div class="row" style="gap:12px;align-items:flex-start"><div class="mq-ic sm">${icon('plane')}</div>
      <div class="grow"><b style="font-size:17px">${title}</b>
        <div class="muted small" style="margin-top:2px">${t('trDist', { km, h: esc(S.home.name), m: madhabName(s.m) })}</div></div></div>
    ${compact && s.status !== 'far' ? '' : `<ul class="tr-list">${lines.map(l => `<li>${l}</li>`).join('')}</ul>`}
    <div class="row" style="margin-top:10px;gap:8px"><button class="btn sm" data-trrules>${icon('book')} ${t('trRules')}</button><span class="tiny grow" style="text-align:end">${t('trAir')}</span></div></div>`;
}
registerSection('start', { id: 'travel', place: 'prayer', title: () => t('secTravel'), render: () => { const c = travelCard(true); return c ? `<div class="sec-h"><h2>${t('secTravel')}</h2></div>${c}` : ''; } });
registerSection('prayer', { id: 'travel', place: 'times', title: () => t('secTravel'), render: () => { const c = travelCard(false); return c ? `<div class="sec-h"><h2>${t('secTravel')}</h2></div>${c}` : ''; } });
// Knöpfe in beiden Karten
document.addEventListener('click', e => { if (e.target.closest('[data-trrules]')) openTravelRules(); });

/* ---------- Regeln & Quellen ---------- */
const TRAVEL_SOURCES = [
  ['TDV İslâm Ansiklopedisi – „Sefer“ (Fıkıh)', 'https://islamansiklopedisi.org.tr/sefer--fikih', 'all'],
  ['TDV İslâm Ansiklopedisi – „Cem‘“ (Namaz)', 'https://islamansiklopedisi.org.tr/cem--namaz', 'all'],
  ['TDV İslâm Ansiklopedisi – „Vakit“ (Kerâhet)', 'https://islamansiklopedisi.org.tr/vakit', 'hanafi'],
  ['SeekersGuidance (Hanafi) – When is a person considered a traveler?', 'https://seekersguidance.org/answers/hanafi-fiqh/when-is-a-person-considered-a-traveler-who-can-shorten-their-prayers/', 'hanafi'],
  ['SeekersGuidance (Maliki), Shaykh Rami Nsour – Joining Prayers While Traveling', 'https://seekersguidance.org/answers/maliki-fiqh/joining-prayers-while-traveling-maliki/', 'maliki'],
  ['SeekersGuidance (Maliki) – The Traveler’s Prayer', 'https://seekersguidance.org/answers/maliki-fiqh/the-travelers-prayer-mixing-madhabs-and-maliki-reference-works/', 'maliki'],
  ['SeekersGuidance (Shafi‘i), Shaykh Irshaad Sedick – Travel-Prayer Dispensations', 'https://seekersguidance.org/answers/prayer-shafii-fiqh/how-should-i-make-up-for-incorrectly-applying-travel-prayer-dispensations/', 'shafii'],
  ['Dar al-Ifta Jordan – Fatwa 2892 (Shafi‘i distance)', 'https://aliftaa.jo/en-fatwas/2892', 'shafii'],
  ['IslamQA – Ibn Qudāma (al-Mughnī) on the length of stay (Hanbali)', 'https://islamqa.info/en/answers/110486', 'hanbali'],
  ['IslamQA – Ibn Mufliḥ (al-Mubdi‘): counting arrival and departure days (Hanbali)', 'https://islamqa.info/en/answers/470854', 'hanbali'],
];
function openTravelRules() {
  const m = madhab();
  const row = k => { const R = MADHABS[k]; return `<tr class="${k === m ? 'me' : ''}"><th>${madhabName(k)}</th><td>${R.km} km</td><td>${t('trTblStay_' + k)}</td><td>${t('trTblQasr_' + R.qasr)}</td><td>${t('trTblJam_' + R.jam)}</td></tr>`; };
  const v = openView(`<div class="v-h"><button class="rbtn" data-back>${icon('back')}</button><h3>${t('trRulesTitle')}</h3><div style="width:44px"></div></div>
    <div class="v-b" style="padding:0 16px 60px">
      <div class="card warn-card">⚠️ ${t('trDisclaimer')}</div>
      ${m ? `<div class="card" style="margin-top:12px"><div class="muted small">${t('yourMadhab')}</div><b style="font-size:18px">${madhabName(m)}</b><p style="margin:8px 0 0;line-height:1.5">${t('trRuleText_' + m)}</p></div>` : ''}
      <h4 class="tr-h">${t('trCompare')}</h4>
      <div class="card" style="padding:6px;overflow-x:auto"><table class="tr-tbl"><tr><th></th><th>${t('trTblDist')}</th><th>${t('trTblStay')}</th><th>${t('trTblQasr')}</th><th>${t('trTblJam')}</th></tr>${MADHAB_KEYS.map(row).join('')}</table></div>
      <h4 class="tr-h">${t('trCommon')}</h4>
      <div class="card"><ul class="tr-list" style="margin:0">${['trC1', 'trC2', 'trC3', 'trC4', 'trC5'].map(k => `<li>${t(k, { m: TRAVEL_MAYBE_KM })}</li>`).join('')}</ul></div>
      <h4 class="tr-h">${t('kerahatTitle')}</h4>
      <div class="card"><p style="margin:0;line-height:1.5">${t('kerahatText', { a: KERAHAT.sunrise, b: KERAHAT.noon, c: KERAHAT.sunset })}</p></div>
      <h4 class="tr-h">${t('trSources')}</h4>
      <div class="card src-list">${TRAVEL_SOURCES.map(([n, u, k]) => `<a href="${u}" target="_blank" rel="noopener"><b>${esc(n)}</b><span>${k === 'all' ? t('trAllSchools') : madhabName(k)} · ${esc(new URL(u).host)}</span></a>`).join('')}</div>
      <p class="tiny" style="margin:14px 6px 0">${t('trDisclaimer')}</p></div>`);
  $('[data-back]', v.el).onclick = v.close;
}

/* ---------- Einrichtung beim ersten Start ---------- */
function openOnboarding(force) {
  if (!force && S.onboarded) return;
  let step = 0; const draft = { lang: S.lang, madhab: S.madhab || '', home: S.home || S.loc };
  const v = openView(`<div class="v-b onb" style="padding:calc(var(--sat) + 18px) 20px 40px"><div id="onbIn"></div></div>`);
  const L = [['de', 'Deutsch'], ['tr', 'Türkçe'], ['en', 'English'], ['ar', 'العربية']];
  const draw = () => {
    const box = $('#onbIn', v.el), dots = `<div class="onb-dots">${[0, 1, 2].map(i => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
    if (step === 0) box.innerHTML = `<img src="icons/icon-192.png" class="onb-logo" alt=""><h2>${t('onbWelcome')}</h2><p class="muted">${t('onbWelcomeT')}</p>
      <h4 class="tr-h">${t('sLang')}</h4><div class="flags">${L.map(([k, n]) => `<button data-l="${k}" class="${draft.lang === k ? 'on' : ''}">${FLAGS[k]}${n}</button>`).join('')}</div>
      <button class="btn pri full" style="margin-top:22px" data-next>${t('next')}</button>${dots}`;
    if (step === 1) box.innerHTML = `<h2>${t('onbMadhab')}</h2><p class="muted">${t('onbMadhabT')}</p>
      <div class="set-box">${MADHAB_KEYS.map(k => `<button class="set-row mz ${draft.madhab === k ? 'on' : ''}" data-mz="${k}" style="width:100%"><span class="grow" style="text-align:start"><b>${madhabName(k)}</b><span>${t('mzSub_' + k)}</span></span><span class="radio"></span></button>`).join('')}</div>
      <p class="tiny" style="margin:10px 4px">${t('onbMadhabNote')}</p>
      <div class="row" style="gap:10px;margin-top:12px"><button class="btn" data-prev>${t('back')}</button><button class="btn pri grow" data-next ${draft.madhab ? '' : 'disabled'}>${t('next')}</button></div>
      <button class="btn-link" data-skipm>${t('onbSkip')}</button>${dots}`;
    if (step === 2) box.innerHTML = `<h2>${t('onbHome')}</h2><p class="muted">${t('onbHomeT')}</p>
      <div class="card row" style="margin:12px 0">${icon('home')}<div class="grow"><div class="muted small">${t('homeLocL')}</div><b style="font-size:17px">${placeLabel(draft.home)}</b></div></div>
      <button class="btn full" data-gps>${icon('gps')} ${t('useGps')}</button>
      <div class="search" style="margin-top:10px">${icon('search')}<input id="onbQ" placeholder="${t('searchCity')}" autocomplete="off"></div><div id="onbL"></div>
      <p class="tiny" style="margin:10px 4px">${t('trAirLong', { m: TRAVEL_MAYBE_KM })}</p>
      <div class="row" style="gap:10px;margin-top:12px"><button class="btn" data-prev>${t('back')}</button><button class="btn pri grow" data-done>${t('onbDone')}</button></div>
      <button class="btn-link" data-skiph>${t('onbSkip')}</button>${dots}`;
    bind();
  };
  const bind = () => {
    const b = v.el;
    $$('[data-l]', b).forEach(x => x.onclick = () => { draft.lang = S.lang = x.dataset.l; applyTheme(); draw(); });
    $$('[data-mz]', b).forEach(x => x.onclick = () => { draft.madhab = x.dataset.mz; draw(); });
    const n = $('[data-next]', b); if (n) n.onclick = () => { step++; draw(); };
    const p = $('[data-prev]', b); if (p) p.onclick = () => { step--; draw(); };
    const g = $('[data-gps]', b); if (g) g.onclick = async () => { try { draft.home = await gpsPlace(); draw(); } catch (e) { toast(navigator.geolocation ? t('gpsDenied') : t('gpsNo')); } };
    const q = $('#onbQ', b); if (q) q.oninput = () => cityResults(q.value, $('#onbL', b), P => { draft.home = P; draw(); });
    // Rechtsschule und Heimatort sind freiwillig – später in den Einstellungen nachholbar
    const sm = $('[data-skipm]', b); if (sm) sm.onclick = () => { draft.madhab = ''; step++; draw(); };
    const finish = home => {
      S.lang = draft.lang; S.madhab = draft.madhab; S.home = home; S.onboarded = 1;
      if (home && (!S.loc || !S.loc.lat)) S.loc = home;
      clearTimes(); save(); v.close(); applyTheme(); renderAll(); toast(t(draft.madhab && home ? 'onbSaved' : 'onbLater'));
    };
    const d = $('[data-done]', b); if (d) d.onclick = () => finish(draft.home);
    const sh = $('[data-skiph]', b); if (sh) sh.onclick = () => finish(null);
  };
  draw();
}

/* Städtesuche (wie im Standort-Fenster) */
async function cityResults(q, box, pick) {
  q = q.trim().toLocaleLowerCase(); if (!box) return; if (q.length < 2) { box.innerHTML = ''; return; }
  const db = await cityDB(), norm = x => x.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), nq = norm(q);
  const al = Object.entries(CITY_ALIAS).filter(([k]) => k.startsWith(nq) && nq.length >= 3).map(([, v]) => norm(v));
  const hits = []; for (const c of db) if (al.includes(norm(c[0]))) hits.push(c);
  for (const c of db) { const n = norm(c[0]); if (!hits.includes(c) && (n.startsWith(nq) || (nq.length > 3 && n.includes(nq)))) { hits.push(c); if (hits.length >= 30) break; } }
  box.innerHTML = hits.map((c, i) => `<button class="city" style="width:100%" data-ci="${i}"><b>${esc(c[0])}</b><span>${esc(countryName(c[1]))}</span></button>`).join('') || `<div class="empty">${t('noResults')}</div>`;
  $$('[data-ci]', box).forEach(b => b.onclick = () => { const c = hits[+b.dataset.ci]; pick(mkPlace(c[0], c[1], c[2], c[3])); });
}

/* ---------- Heimatort ändern (Einstellungen) ---------- */
function openHomePicker(done) {
  const sh = openSheet(t('homeLocL'), `<p class="muted" style="margin:0 4px 12px">${t('onbHomeT')}</p>
    <button class="btn full" data-gps>${icon('gps')} ${t('useGps')}</button>
    <button class="btn full" style="margin-top:8px" data-cur>${icon('pin')} ${t('homeUseCur', { n: esc(S.loc.name) })}</button>
    <div class="search" style="margin-top:10px">${icon('search')}<input id="hpQ" placeholder="${t('searchCity')}" autocomplete="off"></div><div id="hpL"></div>
    <p class="tiny" style="margin:10px 4px">${t('trAirLong', { m: TRAVEL_MAYBE_KM })}</p>
    ${S.home ? `<button class="btn full" style="margin-top:6px;color:var(--danger)" data-rmhome>${icon('trash')} ${t('homeRemove')}</button>` : ''}`);
  const set = P => { S.home = P; save(); sh.close(); renderAll(); toast(t('homeSet', { n: P.name })); done && done(); };
  $('[data-gps]', sh.body).onclick = async () => { try { set(await gpsPlace()); } catch (e) { toast(navigator.geolocation ? t('gpsDenied') : t('gpsNo')); } };
  $('[data-cur]', sh.body).onclick = () => set({ ...S.loc });
  const rm = $('[data-rmhome]', sh.body); if (rm) rm.onclick = () => { S.home = null; save(); sh.close(); renderAll(); done && done(); };
  $('#hpQ', sh.body).oninput = e => cityResults(e.target.value, $('#hpL', sh.body), set);
}

/* DC Counter: screens and buttons. */
(async () => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const main = $('#main'), dlg = $('#dlg');
  const F = DC.fmt, S = () => Store.settings;
  const today = () => DC.dayOf(DC.localNow(), S().cutoff);
  const money = (v, cur = S().base) => { try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur, maximumFractionDigits: v % 1 && v < 1000 ? 2 : 0 }).format(v); } catch { return `${cur} ${F(v, 2)}`; } };
  const litres = ml => ml < 1000 ? `${F(ml, 0)} ml` : `${F(ml / 1000, ml < 1e5 ? 2 : 0)} L`;
  const time = t => { const h = +t.slice(11, 13); return `${h % 12 || 12}:${t.slice(14, 16)} ${h < 12 ? 'am' : 'pm'}`; };
  const hourName = h => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
  const plural = (n, w) => `${F(n)} ${w}${n === 1 ? '' : 's'}`;
  const view = { page: 'today', tab: 'overview', year: null, shown: 30 };

  /* ---- The can: original artwork ---- */
  const can = () => `<svg class="can" viewBox="0 0 160 280" role="img" aria-label="Animated cola can"><g class="body">
    <path d="M34 26h92l10 20v196l-12 24H36l-12-24V46z" fill="#D8D9DE"/><path d="M34 26h92l8 16H26z" fill="#fff"/><path d="M28 250h104l-8 16H36z" fill="#fff"/><ellipse cx="80" cy="26" rx="46" ry="8" fill="#E9E2DE"/><ellipse cx="80" cy="26" rx="37" ry="5" fill="#BDB1AB"/><path d="M70 25c0-5 24-5 24 0s-24 5-24 0" fill="#fff"/>
    <g class="fizz" fill="#24100E">${[[42, 5, 0], [62, 3, 1.2], [84, 6, 2.1], [104, 4, .6], [120, 5, 1.7], [52, 4, 2.7], [96, 3, 3.1]].map(([x, r, d]) => `<circle cx="${x}" cy="${238}" r="${r}" style="animation-delay:-${d}s"/>`).join('')}</g>
    <path d="M24 118c28-18 56 14 112-8v76c-40 20-78-14-112 6z" fill="#DD0517"/><text x="80" y="166" text-anchor="middle" transform="rotate(-6 80 160)" font-family="Chango,sans-serif" font-size="38" fill="#fff">Cola</text>
    <path d="M36 52v186" stroke="#fff" stroke-opacity=".28" stroke-width="6" stroke-linecap="round"/></g>
    <g class="splash" fill="#24100E">${[[-50, -40, 6], [-26, -66, 8], [4, -78, 7], [32, -62, 9], [54, -36, 6]].map(([x, y, r]) => `<circle cx="80" cy="22" r="${r}" style="--x:${x}px;--y:${y}px"/>`).join('')}</g></svg>`;

  const icon = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const PAGES = [['today', 'Today', '<path d="M7 5h10l1 3v9l-1 3H7l-1-3V8zM10 5V3M12 10v5M9.500 12.500h5"/>'], ['entries', 'Entries', '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'], ['analysis', 'Analysis', '<path d="M5 20v-8M12 20V5M19 20v-5"/>'], ['settings', 'Settings', '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>'], ['about', 'About', '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8h.01"/>']];
  function nav() { $('#nav').innerHTML = `<div class="brand">${can()}<b>DC Counter</b></div>` + PAGES.map(([id, n, p]) => `<a href="#${id}"${view.page === id ? ' aria-current="page"' : ''}>${icon(p)}${n}</a>`).join(''); }

  /* ---- Messages ---- */
  function toast(msg, label, fn, ms = 6000) {
    const t = $('#toast'), d = document.createElement('div'), s = document.createElement('span');
    s.textContent = msg; d.append(s);
    if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { d.remove(); fn(); }; d.append(b); } else d.style.paddingRight = '16px';
    while (t.children.length > 1) t.firstChild.remove();
    t.append(d); if (ms) setTimeout(() => d.remove(), ms); return d;
  }
  const oops = err => toast('That didn’t save: ' + (err?.message || err), null, null, 9000);
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* ---- Saving ---- */
  const reached = () => { const y = today().slice(0, 4); return new Set(DC.milestones(Store.entries.filter(e => e.day.startsWith(y)), S(), today()).filter(m => m.date).map(m => m.title)); };
  const blank = () => ({ kind: 'drink', count: 1, ml: S().defaultSize, cur: S().active, price: DC.priceFor(S(), S().active, S().defaultSize), where: '', why: '', type: '', alcohol: false, spirit: '', measures: null });
  async function commit(e, isNew) {
    const before = reached(), old = Store.get(e.id);
    const s = S(); e.day = DC.dayOf(e.t, s.cutoff);
    if (e.price == null) { e.cur = ''; e.rate = null; } else if (!old || old.cur !== e.cur || !old.rate) e.rate = s.currencies[e.cur] || 1;
    const none = Store.get('none_' + e.day), extra = none && !none.deleted ? [{ ...none, deleted: true }] : [];
    try { await Store.save(e, ...extra); } catch (err) { oops(err); return false; }
    const t = today(), ml = DC.sum(DC.drinksOf(Store.entries).filter(x => x.day === e.day), s).ml, over = ml - DC.limitFor(s, e.day);
    const hit = DC.milestones(Store.entries.filter(x => x.day.startsWith(t.slice(0, 4))), s, t).filter(m => m.date && !before.has(m.title));
    toast(isNew ? `Logged ${F(e.count)} × ${e.ml} ml${e.day === t ? '' : ' for ' + DC.niceDay(e.day)}.${over > 0 ? ` ${litres(over)} over that day’s limit.` : ''}` : 'Changes saved.', 'Undo', () => Store.save(old && !isNew ? old : { ...e, deleted: true }, ...(none && extra.length ? [none] : [])).catch(oops));
    if (isNew && hit.length) toast(`Milestone: ${hit[hit.length - 1].title}!`);
    return true;
  }
  async function quick() {
    const now = Date.now(), c = $('.hero .can');
    if (await commit({ id: DC.newId(), createdAt: now, t: DC.localNow(), ...blank() }, true)) { const n = $('.hero .can') || c; n?.classList.remove('pop'); void n?.getBoundingClientRect(); n?.classList.add('pop'); setTimeout(() => n?.classList.remove('pop'), 850); }
  }
  async function markNone(day) {
    if (day > today()) return toast('That day hasn’t happened yet.');
    if (DC.drinksOf(Store.entries).some(e => e.day === day)) return toast(`You’ve logged a drink on ${DC.niceDay(day)}. Delete it first if that’s wrong.`);
    const id = 'none_' + day, old = Store.get(id);
    try { await Store.save({ id, kind: 'none', day, createdAt: old?.createdAt || Date.now(), deleted: false }); toast(`${DC.niceDay(day)} marked as Diet Coke-free.`, 'Undo', () => Store.save({ ...Store.get(id), deleted: true }).catch(oops)); } catch (e) { oops(e); }
  }

  /* ---- Entry form ---- */
  const opts = (list, sel) => list.map(([v, n]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const chips = (name, title, list, sel) => `<fieldset><legend>${title} <span class="soft small">optional</span></legend><div class="chips">${list.map(v => `<label><input type="checkbox" name="${name}" value="${v}"${v === sel ? ' checked' : ''}><span>${v}</span></label>`).join('')}</div></fieldset>`;
  function show(html) { dlg.innerHTML = html; dlg.showModal(); dlg.scrollTop = 0; $('#toast').replaceChildren(); dlg.append($('#toast')); }
  dlg.addEventListener('close', () => document.body.append($('#toast')));
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  function form(entry) {
    const isNew = !entry, e = entry || { ...blank(), t: DC.localNow() }, std = DC.SIZES.includes(e.ml);
    const curs = Object.keys(S().currencies); if (e.cur && !curs.includes(e.cur)) curs.push(e.cur);
    let priceEdited = !isNew, timeEdited = !isNew;
    show(`<form novalidate><div class="bar"><h2 id="dlgTitle">${isNew ? 'Log with details' : 'Edit entry'}</h2><button type="button" data-x>Close</button></div>
      <div class="two"><div><label class="lab" for="fCount">How many</label><div class="step"><button type="button" data-d="-0.5" aria-label="Half less">−</button><input id="fCount" type="number" inputmode="decimal" min="0.5" max="50" step="0.5" value="${e.count}"><button type="button" data-d="0.5" aria-label="Half more">+</button></div></div>
      <label><span>Size</span><select id="fSize">${opts([[150, '150 ml mini'], [250, '250 ml'], [330, '330 ml can'], [500, '500 ml bottle'], ['custom', 'Custom size']], std ? e.ml : 'custom')}</select></label></div>
      <label id="fMlBox"${std ? ' hidden' : ''}><span>Custom size in ml</span><input id="fMl" type="number" inputmode="numeric" min="1" max="5000" value="${std ? '' : e.ml}"></label>
      <label><span>Date and time</span><input id="fT" type="datetime-local" value="${e.t}" max="${DC.localNow()}"><small id="fDay" class="soft"></small></label>
      <div class="two"><label><span>Price each <span class="soft small" style="display:inline">optional</span></span><input id="fPrice" type="number" inputmode="decimal" min="0" step="any" value="${e.price ?? ''}"></label><label><span>Currency</span><select id="fCur">${opts(curs.map(c => [c, c]), e.cur || S().active)}</select></label></div>
      ${chips('where', 'Where', DC.WHERE, e.where)}${chips('why', 'Why', DC.WHY, e.why)}${chips('type', 'Type', DC.TYPE, e.type)}
      <label class="sw"><input id="fAlc" type="checkbox"${e.alcohol ? ' checked' : ''}> Mixed with alcohol</label>
      <div class="two" id="fMix"${e.alcohol ? '' : ' hidden'}><label><span>Spirit</span><select id="fSpirit">${opts([['', 'Not set'], ...DC.SPIRITS.map(x => [x, x])], e.spirit)}</select></label><label><span>Measures</span><input id="fMeas" type="number" inputmode="decimal" min="0" max="50" step="0.5" value="${e.measures ?? ''}"></label></div>
      <p id="fErr" class="bad" role="alert" hidden></p>
      <div class="foot">${isNew ? '' : '<button type="button" data-del>Delete</button>'}<button class="go">${isNew ? 'Log it' : 'Save changes'}</button></div></form>`);
    const f = $('form', dlg), ml = () => $('#fSize').value === 'custom' ? +$('#fMl').value : +$('#fSize').value;
    const day = () => { const t = $('#fT').value; $('#fDay').textContent = t ? 'Counts towards ' + DC.niceDay(DC.dayOf(t, S().cutoff), true) : ''; }; day();
    const price = () => { if (!priceEdited) $('#fPrice').value = DC.priceFor(S(), $('#fCur').value, ml()) ?? ''; };
    f.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if ('x' in b.dataset) dlg.close();
      if (b.dataset.d) { const n = +$('#fCount').value || 0; $('#fCount').value = Math.max(.5, Math.min(50, Math.round((n + +b.dataset.d) * 2) / 2)); }
      if ('del' in b.dataset) { dlg.close(); Store.save({ ...e, deleted: true }).then(() => toast('Entry deleted.', 'Undo', () => Store.save(e).catch(oops))).catch(oops); }
    };
    f.onchange = ev => {
      const t = ev.target;
      if (t.name) $$(`[name=${t.name}]`, f).forEach(c => { if (c !== t) c.checked = false; });
      if (t.id === 'fSize') { $('#fMlBox').hidden = t.value !== 'custom'; if (t.value === 'custom') $('#fMl').focus(); }
      if (t.id === 'fAlc') $('#fMix').hidden = !t.checked;
      if (['fSize', 'fMl', 'fCur'].includes(t.id)) price();
    };
    f.oninput = ev => { if (ev.target.id === 'fPrice') priceEdited = true; if (ev.target.id === 'fT') { timeEdited = true; day(); } };
    f.onsubmit = async ev => {
      ev.preventDefault();
      const fail = (m, id) => { const p = $('#fErr'); p.textContent = m; p.hidden = false; $(id).focus(); };
      const count = +$('#fCount').value, size = ml(), t = timeEdited ? $('#fT').value.slice(0, 16) : DC.localNow(), pv = $('#fPrice').value.trim(), alc = $('#fAlc').checked, me = $('#fMeas').value.trim();
      if (!DC.validCount(count)) return fail('Use whole numbers or halves, such as 1, 1.5 or 2.', '#fCount');
      if (!(size >= 1 && size <= 5000)) return fail('Enter a size between 1 and 5000 ml.', '#fMl');
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t)) return fail('Choose a date and time.', '#fT');
      if (t > DC.localNow()) return fail('That time is in the future. Choose now or earlier.', '#fT');
      if (($('#fPrice').validity.badInput) || (pv && !(+pv >= 0))) return fail('Enter the price as a number, or leave it empty.', '#fPrice');
      if (alc && (($('#fMeas').validity.badInput) || (me && !(+me >= 0 && +me <= 50)))) return fail('Enter measures as a number, or leave it empty.', '#fMeas');
      const pick = n => $(`[name=${n}]:checked`, f)?.value || '';
      const out = { ...e, id: e.id || DC.newId(), createdAt: e.createdAt || Date.now(), kind: 'drink', count, ml: size, t, price: pv ? +pv : null, cur: $('#fCur').value, where: pick('where'), why: pick('why'), type: pick('type'), alcohol: alc, spirit: alc ? $('#fSpirit').value : '', measures: alc && me ? +me : null };
      f.querySelector('.go').disabled = true;
      if (await commit(out, isNew)) dlg.close(); else f.querySelector('.go').disabled = false;
    };
  }
  function noneForm() {
    const y = DC.addDays(today(), -1);
    show(`<form><div class="bar"><h2 id="dlgTitle">Mark a Diet Coke-free day</h2><button type="button" data-x>Close</button></div><label><span>Which day</span><input id="nDay" type="date" value="${y}" max="${today()}" required></label><div class="foot"><button class="go">Mark as none</button></div></form>`);
    $('[data-x]', dlg).onclick = () => dlg.close();
    $('form', dlg).onsubmit = ev => { ev.preventDefault(); const d = $('#nDay').value; if (d) { dlg.close(); markNone(d); } };
  }

  /* ---- Shared pieces ---- */
  function status() {
    const m = Store.meta, n = Store.pending();
    if (!m.conn) return 'Saved on this device';
    if (Store.busy) return 'Syncing…';
    if (n) return `${n} waiting to sync`;
    if (m.syncError && navigator.onLine) return 'Sync problem';
    return m.lastSync ? 'Synced ' + time(DC.localNow(new Date(m.lastSync))) : 'Not synced yet';
  }
  const row = e => `<li><button data-edit="${esc(e.id)}"><span class="n">${F(e.count)}×</span><span>${e.ml} ml${e.type ? ' ' + esc(e.type.toLowerCase()) : ''}${e.alcohol ? ` + ${esc((e.spirit || 'alcohol').toLowerCase())}` : ''}<span class="m">${[time(e.t) + (e.t.slice(0, 10) !== e.day ? ' (' + DC.niceDay(e.t.slice(0, 10)) + ')' : ''), e.where, e.why, e.price != null ? money(e.price * e.count, e.cur) : ''].filter(Boolean).map(esc).join(' · ')}</span></span><span class="soft">Edit</span></button></li>`;
  const table = (cap, data, unit) => `<details><summary>Show as a table</summary><table><thead><tr><th>${cap}</th><th>${unit}</th></tr></thead><tbody>${data.map(d => `<tr><td>${esc(d.name || d.label)}</td><td>${F(d.v)}</td></tr>`).join('')}</tbody></table></details>`;
  function vbars(data, cap, { limit, every = 1, unit = 'Diet Cokes' } = {}) {
    const max = Math.max(1, limit || 0, ...data.map(d => Math.max(d.v, d.prev || 0))) * 1.06;
    return `<div class="vb">${limit ? `<span class="lim" style="height:${limit / max * 100}%"></span>` : ''}${data.map(d => `<div data-tip="${esc(d.tip)}">${d.prev != null ? `<i class="ghost" style="height:${d.prev / max * 100}%"></i>` : ''}<i class="${d.over ? 'over' : ''}" style="height:${d.v / max * 100}%"></i></div>`).join('')}</div><div class="xl" aria-hidden="true">${data.map((d, i) => `<span>${i % every ? '' : esc(d.label)}</span>`).join('')}</div>${table(cap, data, unit)}`;
  }
  const hbars = (title, data, empty) => { const max = Math.max(...data.map(d => d.v), 1); return `<div><h3>${title}</h3>${data.length ? `<div class="hb" style="margin-top:10px">${data.map(d => `<div><span>${esc(d.label)}</span><i style="width:${d.v / max * 100}%"></i><b>${F(d.v)}</b></div>`).join('')}</div>` : `<p class="soft small">${empty}</p>`}</div>`; };
  const byDow = dr => DC.DOW.map((label, i) => { const v = dr.filter(e => DC.dow(e.day) === i).reduce((a, e) => a + e.count, 0); return { label, v, tip: `${label}: ${F(v)}` }; });
  const byHour = dr => Array.from({ length: 24 }, (_, h) => { const v = dr.filter(e => +e.t.slice(11, 13) === h).reduce((a, e) => a + e.count, 0); return { label: hourName(h), v, h, tip: `${hourName(h)}: ${F(v)}` }; });

  /* ---- Today ---- */
  function pageToday() {
    const s = S(), t = today(), dr = DC.drinksOf(Store.entries).filter(e => e.day === t), a = DC.sum(dr, s), lim = DC.limitFor(s, t), none = Store.get('none_' + t), isNone = none && !none.deleted && !dr.length;
    const y = DC.addDays(t, -1), yLogged = DC.byDay(Store.entries).has(y), any = DC.live(Store.entries).length;
    const lastB = Store.meta.lastBackup || Store.meta.firstRun || 0, remind = any && Date.now() - lastB > 30 * 864e5 && Date.now() > (Store.meta.snooze || 0);
    const late = DC.localNow().slice(0, 10) !== t;
    main.innerHTML = `<section class="hero"><div class="bar"><b>${s.owner ? esc(s.owner) + '’s DC Counter' : 'DC Counter'}</b><button class="chip" data-act="sync">${esc(status())}</button></div>
      <div class="now"><div><p>${DC.niceDay(t)}</p><h1 class="big" aria-label="${F(a.n)} Diet Cokes today">${F(a.n)}</h1><p>${isNone ? 'Diet Coke-free day' : a.n === 1 ? 'Diet Coke today' : 'Diet Cokes today'}</p></div>${can()}</div>
      <div><div class="track"><i style="width:${Math.min(100, lim ? a.ml / lim * 100 : 100)}%"></i></div><p class="small">${a.ml > lim ? `<b>${litres(a.ml - lim)} over your ${litres(lim)} limit</b>` : `${litres(a.ml)} of your ${litres(lim)} limit`}${late ? `. Counts as ${DC.niceDay(t)} until ${hourName(s.cutoff)}` : ''}</p></div>
      <div class="acts"><button class="main dark" data-act="quick">+1 · ${s.defaultSize} ml</button><button class="alt" data-act="form">Add with details</button><button class="alt" data-act="none"${dr.length || isNone ? ' disabled' : ''}>${isNone ? 'Marked as none' : 'None today'}</button></div></section>
      ${any && !yLogged && Store.entries.some(e => e.day < y) ? `<div class="note"><p>Nothing logged for ${DC.niceDay(y)}.</p><button data-act="noneY">It was none</button><button data-act="form">Add an entry</button></div>` : ''}
      ${remind ? `<div class="note"><p>It’s been a month. Save a backup file somewhere safe?</p><button data-act="backup">Download backup</button><button class="link" data-act="snooze">Later</button></div>` : ''}
      <section class="sec"><h2>Today’s entries</h2>${dr.length ? `<ul class="log">${dr.reverse().map(row).join('')}</ul>` : `<p class="soft">${isNone ? 'You marked today as none. Logging a drink will replace that.' : 'Nothing yet. Tap +1 when you open one, or “None today” before bed.'}</p>`}</section>`;
  }

  /* ---- Entries ---- */
  function pageEntries() {
    const m = new Map(); for (const e of DC.live(Store.entries)) m.has(e.day) ? m.get(e.day).push(e) : m.set(e.day, [e]);
    const days = [...m.keys()].sort().reverse();
    main.innerHTML = `<div class="head"><h1>Entries</h1><div class="set" style="margin-top:12px"><div class="acts2"><button class="go" data-act="form">Add an entry</button><button data-act="noneForm">Mark a free day</button></div></div></div><section class="sec" style="padding-top:4px">${days.length ? days.slice(0, view.shown).map(d => { const dr = DC.drinksOf(m.get(d)); return `<div class="dayhead"><span>${DC.niceDay(d, true)}</span><span class="soft">${dr.length ? litres(DC.sum(dr, S()).ml) : 'None'}</span></div>${dr.length ? `<ul class="log">${dr.reverse().map(row).join('')}</ul>` : `<div class="bar"><p class="soft small">Diet Coke-free</p><button class="link small" data-unnone="${d}">Remove mark</button></div>`}`; }).join('') : '<p class="soft pad" style="padding-inline:0">Your entries will appear here, newest first. You can add past ones too.</p>'}${days.length > view.shown ? '<p style="margin-top:20px"><button data-act="more">Show older days</button></p>' : ''}</section>`;
  }

  /* ---- Analysis ---- */
  const years = () => [...new Set([today().slice(0, 4), ...DC.live(Store.entries).map(e => e.day.slice(0, 4))])].sort().reverse();
  function pageAnalysis() {
    const ys = years(); if (!view.year || (view.year !== 'all' && !ys.includes(view.year))) view.year = ys[0];
    const all = view.year === 'all', list = all ? DC.live(Store.entries) : DC.live(Store.entries).filter(e => e.day.startsWith(view.year)), dr = DC.drinksOf(list);
    const tabs = [['overview', 'Overview'], ['review', all ? 'All-time review' : `${view.year} review`], ['milestones', 'Milestones'], ['silly', 'Silly comparisons']];
    main.innerHTML = `<div class="head"><div class="bar"><h1>Analysis</h1><select id="year" aria-label="Year">${opts([...ys.map(y => [y, y]), ['all', 'All time']], view.year)}</select></div><div class="tabs" role="tablist">${tabs.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${view.tab === k}">${n}</button>`).join('')}</div></div><div id="panel" role="tabpanel">${({ overview, review, milestones, silly })[view.tab](list, dr, all)}</div>`;
  }
  const nothing = all => `<section class="sec"><p class="soft">No Diet Cokes logged ${all ? 'yet' : 'in ' + view.year}. This fills in as you go.</p></section>`;
  /* Days of the period that have happened since tracking began in it. */
  function span(list) { if (!list.length) return 0; const d = list.map(e => e.day).sort(), y = view.year, end = y === 'all' || y === today().slice(0, 4) ? today() : y + '-12-31'; return DC.diffDays(d[0], end < d[d.length - 1] ? d[d.length - 1] : end) + 1; }

  function overview(list, dr, all) {
    const s = S(), t = today(), sum = DC.sum(dr, s), days = DC.byDay(list), alld = DC.drinksOf(Store.entries);
    const cur = all || view.year === t.slice(0, 4), wk = DC.addDays(t, -DC.dow(t));
    const per = [['Today', t], ['This week', wk], ['This month', t.slice(0, 8) + '01'], ['This year', t.slice(0, 5) + '01-01']].map(([n, from]) => [n, DC.sum(DC.inRange(alld, from, t), s)]);
    const free = DC.streak(days, DC.isFree, t), within = DC.streak(days, DC.isWithin(s), t), ok = [...days].filter(([d, v]) => v.ml <= DC.limitFor(s, d)).length;
    const last = Array.from({ length: 30 }, (_, i) => DC.addDays(t, i - 29)), dayMap = DC.byDay(Store.entries);
    const bars = last.map(d => { const v = dayMap.get(d); return { label: +d.slice(8) + ' ' + DC.MON[+d.slice(5, 7) - 1], name: DC.niceDay(d), v: v ? v.ml : 0, over: v && v.ml > DC.limitFor(s, d), tip: `${DC.niceDay(d)}: ${v ? v.n ? `${F(v.n)}, ${litres(v.ml)}` : 'none' : 'not logged'}` }; });
    if (!list.length && !cur) return nothing(all);
    return `<section class="sec"><div class="tiles"><div><b>${F(sum.n)}</b>Diet Cokes</div><div><b>${litres(sum.ml)}</b>in total</div><div><b>${sum.mg >= 1000 ? F(sum.mg / 1000) + ' g' : F(sum.mg, 0) + ' mg'}</b>caffeine, roughly</div><div><b>${sum.priced ? money(sum.spend) : '–'}</b>${sum.priced ? (sum.priced < sum.logs ? `spent (${sum.priced} of ${sum.logs} entries priced)` : 'spent') : 'no prices yet'}</div></div></section>
      ${cur ? `<section class="sec"><h2>Right now</h2><table><thead><tr><th></th><th>Count</th><th>Volume</th><th>Caffeine</th><th>Spend</th></tr></thead><tbody>${per.map(([n, r]) => `<tr><td>${n}</td><td>${F(r.n)}</td><td>${litres(r.ml)}</td><td>${F(r.mg, 0)} mg</td><td>${r.priced ? money(r.spend) : '–'}</td></tr>`).join('')}</tbody></table></section>
      <section class="sec"><h2>Last 30 days</h2>${vbars(bars, 'Day', { limit: DC.limitFor(s, t), every: 7, unit: 'ml' })}<div class="key"><span><i style="background:var(--bar)"></i>Within limit</span><span><i style="background:var(--over)"></i>Over limit</span><span>Dashed line: today’s limit, ${litres(DC.limitFor(s, t))}</span></div></section>` : ''}
      <section class="sec"><h2>Streaks and limit</h2><div class="tiles"><div><b>${F(ok)} of ${F(days.size)}</b>logged days within limit</div><div><b>${plural(within.best.len, 'day')}</b>longest run within limit${cur ? `, now ${within.current}` : ''}</div><div><b>${plural(free.best.len, 'day')}</b>longest Diet Coke-free run${cur ? `, now ${free.current}` : ''}</div><div><b>${days.size ? F(sum.n / days.size, 2) : '–'}</b>average per logged day</div></div><p class="soft small" style="margin-top:12px">Only days you log or mark as none count. An unlogged day ends a streak.</p></section>
      ${dr.length ? `<section class="sec cols"><div><h2>By weekday</h2>${vbars(byDow(dr), 'Weekday')}</div><div><h2>By time of day</h2>${vbars(byHour(dr), 'Hour', { every: 6 })}</div></section>` : ''}`;
  }

  function calendar(list) {
    const y = view.year, m = DC.byDay(list), t = today(), cls = n => n === 0 ? 'z' : n <= 1 ? 'a' : n <= 2 ? 'b' : n <= 3 ? 'c' : 'd';
    return `<div class="cal">${DC.MON.map((mn, i) => { const first = `${y}-${DC.p2(i + 1)}-01`, n = new Date(Date.UTC(+y, i + 1, 0)).getUTCDate(); return `<div><p>${mn}</p><div>${'<i class="e"></i>'.repeat(DC.dow(first))}${Array.from({ length: n }, (_, k) => { const d = DC.addDays(first, k), v = m.get(d); return `<i class="${v ? cls(v.n) : ''}" data-tip="${DC.niceDay(d)}: ${v ? v.n ? `${F(v.n)}, ${litres(v.ml)}` : 'none' : d > t ? 'still to come' : 'not logged'}"></i>`; }).join('')}</div></div>`; }).join('')}</div><div class="key"><span><i class="u"></i>Not logged</span><span><i class="z"></i>None</span><span><i class="a"></i>Up to 1</span><span><i class="b"></i>Up to 2</span><span><i class="c"></i>Up to 3</span><span><i class="d"></i>More</span></div>`;
  }
  function review(list, dr, all) {
    if (!dr.length) return nothing(all);
    const s = S(), t = today(), sum = DC.sum(dr, s), days = DC.byDay(list), live = view.year === t.slice(0, 4), y = view.year;
    const big = DC.top([...days].map(([d, v]) => ({ label: d, v: v.n }))), h = DC.top(byHour(dr)), w = DC.top(byDow(dr)), where = DC.group(dr, e => e.where), why = DC.group(dr, e => e.why), type = DC.group(dr, e => e.type), size = DC.group(dr, e => e.ml + ' ml');
    const mix = dr.filter(e => e.alcohol), mixN = mix.reduce((a, e) => a + e.count, 0), nights = new Set(mix.map(e => e.day)).size, spirit = DC.group(mix, e => e.spirit), meas = mix.reduce((a, e) => a + (e.measures || 0), 0), mixDow = DC.top(byDow(mix));
    const prevY = String(+y - 1), tracked = [...DC.byDay(Store.entries).keys()].filter(d => d.startsWith(prevY)).length >= 90, /* so a few test entries never become a comparison */ prev = all || !tracked ? [] : DC.drinksOf(Store.entries).filter(e => e.day.startsWith(prevY)), hasPrev = prev.length > 0;
    const per = (d, i) => d.filter(e => +e.day.slice(5, 7) === i + 1).reduce((a, e) => a + e.count, 0);
    const months = all ? years().slice().reverse().map(yy => { const v = DC.sum(dr.filter(e => e.day.startsWith(yy)), s).n; return { label: yy, v, tip: `${yy}: ${F(v)}` }; }) : DC.MON.map((label, i) => { const v = per(dr, i), p = hasPrev ? per(prev, i) : null; return { label, v, prev: p, tip: `${label}: ${F(v)}${p != null ? ` (${prevY}: ${F(p)})` : ''}` }; });
    // Compare like with like: this year so far against the same dates last year.
    const cut = live ? prevY + t.slice(4) : prevY + '-12-31', pn = DC.sum(prev.filter(e => e.day <= cut), s).n;
    const done = DC.milestones(list, s, t).filter(m => m.date).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 5), fun = DC.silly(sum, dr, span(list));
    const ok = [...days].filter(([d, v]) => v.ml <= DC.limitFor(s, d)).length, free = [...days.values()].filter(DC.isFree).length;
    return `<section class="story">${can()}<p>${all ? 'All your years' : live ? `${y} so far` : `Your ${y}`} in Diet Coke</p><div class="big">${F(sum.n)}</div><p>That’s ${litres(sum.ml)}, about ${F(sum.mg / 1000)} g of caffeine${sum.priced ? ` and ${money(sum.spend)} spent` : ''}.</p><p>Your biggest day was ${DC.niceDay(big.label, all)}, with ${F(big.v)}. You usually reach for one around ${h.label}, and ${({ Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' })[w.label]} is your busiest day.</p>${where.length || why.length ? `<p>${where.length ? `Favourite place: ${esc(where[0].label.toLowerCase())}. ` : ''}${why.length ? `Top reason: ${esc(why[0].label.toLowerCase())}.` : ''}</p>` : ''}<p>You stayed within your limit on ${F(ok)} of ${plural(days.size, 'logged day')}, and ${free === 1 ? '1 was' : F(free) + ' were'} completely Diet Coke-free.</p>${pn ? `<p>${sum.n === pn ? 'Exactly level with' : `${F(Math.abs(sum.n - pn))} ${sum.n > pn ? 'more' : 'fewer'} than`} ${prevY}${live ? ' by this date' : ''}.</p>` : ''}</section>
      ${all ? '' : `<section class="sec"><h2>Every day of ${y}</h2>${calendar(list)}</section>`}
      <section class="sec"><h2>${all ? 'Year by year' : 'Month by month'}</h2>${vbars(months, all ? 'Year' : 'Month')}${hasPrev ? `<div class="key"><span><i style="background:var(--bar)"></i>${y}</span><span><i style="background:var(--ghost)"></i>${prevY}</span></div>` : ''}</section>
      <section class="sec cols">${hbars('Where', where, 'Add a place to entries to see this.')}${hbars('Why', why, 'Add a reason to entries to see this.')}${hbars('Type', type, 'Add a type to entries to see this.')}${hbars('Size', size, '')}</section>
      <section class="sec"><h2>As a mixer</h2>${mix.length ? `<div class="tiles"><div><b>${F(mixN)}</b>mixed with alcohol</div><div><b>${F(nights)}</b>${nights === 1 ? 'day' : 'days'} with a mixed one</div><div><b>${spirit.length ? esc(spirit[0].label) : '–'}</b>usual spirit</div><div><b>${mixDow.label}</b>most common day${meas ? `, ${F(meas)} measures in all` : ''}</div></div>` : '<p class="soft">No mixed drinks logged.</p>'}</section>
      ${done.length ? `<section class="sec"><h2>Latest milestones</h2>${msList(done)}</section>` : ''}
      <section class="sec"><h2>Put another way</h2><div class="facts">${fun.slice(0, 3).map(fact).join('')}</div></section>`;
  }
  const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#C6F135"/><path d="M7 12.500l3.500 3.500L17 9" fill="none" stroke="#24100E" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/></svg>', ring = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/></svg>';
  const msList = l => `<ul class="ms">${l.map(m => `<li>${m.date ? tick : ring}<span>${m.title}</span><span class="soft small">${m.date ? DC.niceDay(m.date, true) : `${F(m.now)} of ${m.target}${m.unit}`}</span></li>`).join('')}</ul>`;
  function milestones(list) {
    const ms = DC.milestones(list, S(), today()), groups = [...new Set(ms.map(m => m.group))];
    return `<section class="sec"><p class="soft">${view.year === 'all' ? 'Across all your entries.' : `For ${view.year}. Each year starts fresh.`}</p></section><section class="sec cols">${groups.map(g => { const l = ms.filter(m => m.group === g), next = l.find(m => !m.date); return `<div><h2 style="margin-bottom:6px">${g}</h2>${msList([...l.filter(m => m.date), ...(next ? [next] : [])])}</div>`; }).join('')}</section>`;
  }
  const fact = f => `<div><b>${f.big}</b><p>${f.line}</p><p class="soft small">${f.how}</p></div>`;
  function silly(list, dr, all) { return dr.length ? `<section class="sec"><p class="soft" style="margin-bottom:22px">${plural(DC.sum(dr, S()).n, 'Diet Coke')} ${all ? 'so far' : 'in ' + view.year}, measured in things that aren’t Diet Coke. Very rough, and updated with every entry.</p><div class="facts">${DC.silly(DC.sum(dr, S()), dr, span(list)).map(fact).join('')}</div></section>` : nothing(all); }

  /* ---- Settings ---- */
  let installEvent = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if (view.page === 'settings') render(); });
  function pageSettings() {
    const s = S(), m = Store.meta, act = s.active, priced = Store.entries.some(e => e.price != null), others = Object.keys(s.currencies).filter(c => c !== s.base), pr = s.prices[act] || {};
    main.innerHTML = `<div class="head"><h1>Settings</h1></div>
    <section class="sec set"><h2>Google Sheet</h2>${m.conn ? `<p>${m.syncError ? `<span class="bad">${esc(m.syncError)}</span>` : 'Connected.'} ${esc(status())}.</p><div class="acts2"><button class="go" data-act="sync">Sync now</button><button data-act="copyConn">Copy link and key</button><button data-act="resync">Send everything again</button><button data-act="disconnect">Disconnect</button></div>` : `<p class="soft">Entries are saved only on this device until you connect your own Sheet. The <a href="SETUP-GUIDE.html" target="_blank" style="color:inherit">setup guide</a> shows how.</p><form id="conn" class="set"><label><span>Web app link</span><input id="cUrl" type="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec"></label><label><span>Key</span><input id="cKey" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p id="cErr" class="bad" role="alert" hidden></p><button class="go">Connect</button></form>`}</section>
    <section class="sec set"><h2>Daily limit</h2><label><span>330 ml cans per day</span><input id="sLimit" type="number" inputmode="decimal" min="0" max="50" step="0.5" value="${DC.limitFor(s, today()) / 330}"></label><p class="soft small">Changes apply from today. Earlier days keep the limit they had.</p></section>
    <section class="sec set"><h2>Prices</h2><label><span>I’m paying in</span><select id="sActive">${opts(Object.keys(s.currencies).map(c => [c, c]), act)}</select></label><div class="two">${DC.SIZES.map(z => `<label><span>${z} ml, ${esc(act)}</span><input data-price="${z}" type="number" inputmode="decimal" min="0" step="any" placeholder="Not set" value="${pr[z] ?? ''}"></label>`).join('')}</div><p class="soft small">Used to fill in new entries. Past entries keep the price they were saved with.</p>
      <h3>Other currencies</h3>${others.length ? others.map(c => `<div class="two" style="align-items:end"><label><span>1 ${esc(c)} in ${esc(s.base)}</span><input data-rate="${esc(c)}" type="number" inputmode="decimal" min="0" step="any" value="${s.currencies[c]}"></label><button data-rmcur="${esc(c)}">Remove</button></div>`).join('') : ''}<form id="addCur" class="set"><div class="two"><label><span>Currency code</span><input id="nCur" maxlength="3" placeholder="THB" autocapitalize="characters" autocomplete="off"></label><label><span>1 unit in ${esc(s.base)}</span><input id="nRate" type="number" inputmode="decimal" min="0" step="any" placeholder="2.6"></label></div><button>Add currency</button></form>
      ${priced ? '' : `<label><span>Main currency for totals</span><input id="sBase" maxlength="3" value="${esc(s.base)}"></label><p class="soft small">Set this before your first priced entry. It can’t change afterwards.</p>`}</section>
    <section class="sec set"><h2>Logging</h2><label><span>Your name</span><input id="sOwner" maxlength="30" value="${esc(s.owner)}" placeholder="Optional"></label><label><span>Size for the +1 button</span><select id="sSize">${opts(DC.SIZES.map(z => [z, z + ' ml']), s.defaultSize)}</select></label><label><span>A new day starts at</span><select id="sCut">${opts([0, 1, 2, 3, 4, 5, 6].map(h => [h, h ? hourName(h) : 'Midnight']), s.cutoff)}</select></label><p class="soft small">Drinks before this time count towards the day before. Changes affect new entries only.</p><label><span>Caffeine, mg per 100 ml</span><input id="sCaf" type="number" inputmode="decimal" min="0" max="100" step="any" value="${s.caffeine}"></label><p class="soft small">13.9 matches 46 mg per 330 ml, the figure Coca-Cola gives in Great Britain. Recipes vary by country.</p></section>
    <section class="sec set"><h2>Backup and export</h2><div class="acts2"><button data-act="backup">Download backup</button><button data-act="restore">Restore from backup</button><button data-act="csv">Export CSV</button></div><input id="file" type="file" accept=".json,application/json" hidden><p class="soft small">${m.lastBackup ? 'Last backup: ' + DC.niceDay(DC.localNow(new Date(m.lastBackup)).slice(0, 10), true) + '. ' : ''}Restoring adds what’s missing and never removes newer entries.</p></section>
    ${installEvent ? '<section class="sec set"><h2>Home screen</h2><div class="acts2"><button class="go" data-act="install">Install DC Counter</button></div></section>' : ''}<div style="height:32px"></div>`;
  }
  const saveS = patch => Store.saveSettings({ ...structuredClone(S()), ...patch }).then(() => toast('Saved.', null, null, 1800)).catch(oops);
  const codeOf = v => v.trim().toUpperCase();

  function changeSetting(el) {
    const s = structuredClone(S()), v = el.value.trim(), num = +v, bad = msg => { toast(msg); render(true); };
    if (el.id === 'sLimit') { if (v === '' || !(num >= 0 && num <= 50)) return bad('Enter a limit between 0 and 50 cans.'); DC.setLimit(s, today(), num * 330); }
    else if (el.id === 'sActive') s.active = v;
    else if (el.id === 'sOwner') s.owner = v;
    else if (el.id === 'sSize') s.defaultSize = num;
    else if (el.id === 'sCut') s.cutoff = num;
    else if (el.id === 'sCaf') { if (v === '' || !(num >= 0 && num <= 100)) return bad('Enter a number between 0 and 100.'); s.caffeine = num; }
    else if (el.id === 'sBase') { const c = codeOf(v); if (!/^[A-Z]{3}$/.test(c)) return bad('Use a three-letter code, such as INR.'); if (c === s.base) return; if (s.active === s.base) s.active = c; s.currencies = { [c]: 1 }; s.prices = { [c]: {} }; s.active = c; s.base = c; }
    else if (el.dataset.price) { if (el.validity.badInput || num < 0) return bad('Enter the price as a number.'); const p = s.prices[s.active] = s.prices[s.active] || {}; if (num > 0) p[el.dataset.price] = num; else delete p[el.dataset.price]; }
    else if (el.dataset.rate) { if (!(num > 0)) return bad('Enter a rate above 0.'); s.currencies[el.dataset.rate] = num; }
    else return;
    saveS(s);
  }

  function csv() {
    const cell = v => { v = v == null ? '' : String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
    const head = ['Counts towards', 'Status', 'Date', 'Time', 'Count', 'Size ml', 'Volume ml', 'Caffeine mg', 'Price each', 'Currency', 'Rate to ' + S().base, 'Spend ' + S().base, 'Where', 'Why', 'Type', 'Mixed with alcohol', 'Spirit', 'Measures', 'Added on'];
    const rows = DC.live(Store.entries).sort((a, b) => (a.day + (a.t || '')) < (b.day + (b.t || '')) ? -1 : 1).map(e => e.kind === 'none' ? [e.day, 'None that day', '', '', 0, '', 0, 0, '', '', '', '', '', '', '', '', '', '', DC.localNow(new Date(e.createdAt)).replace('T', ' ')] : [e.day, 'Drink', e.t.slice(0, 10), e.t.slice(11), e.count, e.ml, DC.vol(e), Math.round(DC.vol(e) * S().caffeine) / 100, e.price, e.price == null ? '' : e.cur, e.rate, DC.spend(e), e.where, e.why, e.type, e.alcohol ? 'Yes' : 'No', e.spirit, e.measures, DC.localNow(new Date(e.createdAt)).replace('T', ' ')]);
    download(`DC-Counter-${today()}.csv`, '\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv');
  }

  /* ---- About ---- */
  function pageAbout() {
    const b = BUILD_INFO;
    main.innerHTML = `<div class="head"><h1>About DC Counter</h1><p class="soft" style="margin-top:6px">Version ${b.version}, ${b.date}. Everything needed to understand or change this app later.</p></div><section class="sec set"><div class="acts2"><button class="go" data-act="buildInfo">Download build info</button><button data-act="copyPrompt">Copy a request for Claude</button></div></section>
    <div class="sec prose" style="padding-top:0">${b.sections.map(s => `<section><h2>${esc(s.title)}</h2><ul>${s.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></section>`).join('')}
    <section><h2>Files in this app</h2><ul>${b.files.map(([f, d]) => `<li><a href="${f}" target="_blank">${f}</a>: ${esc(d)}</li>`).join('')}</ul></section></div><div style="height:32px"></div>`;
  }

  /* ---- Wiring ---- */
  const renderers = { today: pageToday, entries: pageEntries, analysis: pageAnalysis, settings: pageSettings, about: pageAbout };
  function render(force) {
    if (!force && main.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && document.activeElement.id !== 'year') { const c = $('.chip'); if (c) c.textContent = status(); return; } // never redraw under someone typing
    const f = document.activeElement?.dataset || {}, key = f.act ? `[data-act="${f.act}"]` : f.tab ? `[data-tab="${f.tab}"]` : document.activeElement?.id === 'year' ? '#year' : null;
    const sx = $('.tabs')?.scrollLeft;
    renderers[view.page](); if (sx) $('.tabs') && ($('.tabs').scrollLeft = sx);
    if (key && !dlg.open) $(key, main)?.focus({ preventScroll: true });
  }
  function route() { const p = location.hash.slice(1); const next = renderers[p] ? p : 'today', moved = next !== view.page; view.page = next; view.shown = 30; nav(); render(true); if (moved) scrollTo(0, 0); document.title = 'DC Counter' + (next === 'today' ? '' : ': ' + PAGES.find(x => x[0] === next)[1]); }

  const acts = {
    quick, form: () => form(), noneForm, none: () => markNone(today()), noneY: () => markNone(DC.addDays(today(), -1)),
    more: () => { view.shown += 30; render(true); },
    sync: async () => { if (!Store.meta.conn) { location.hash = 'settings'; return; } const ok = await Store.sync(); toast(ok ? 'Synced with your Sheet.' : Store.meta.syncError || 'Couldn’t sync.'); },
    resync: async () => { const ok = await Store.resync(); toast(ok ? 'Everything is in your Sheet.' : Store.meta.syncError || 'Couldn’t sync.'); },
    disconnect: () => Store.disconnect().then(() => { toast('Disconnected. Your entries stay on this device.'); render(true); }).catch(oops),
    copyConn: () => navigator.clipboard.writeText(`Link: ${Store.meta.conn.url}\nKey: ${Store.meta.conn.key}`).then(() => toast('Copied. Paste them only into your own devices.')).catch(() => toast('Your browser blocked copying.')),
    backup: () => { download(`DC-Counter-backup-${today()}.json`, JSON.stringify(Store.backup(), null, 1), 'application/json'); Store.setMeta({ lastBackup: Date.now() }).catch(oops); },
    snooze: () => Store.setMeta({ snooze: Date.now() + 7 * 864e5 }).catch(oops),
    restore: () => $('#file').click(), csv,
    install: async () => { const e = installEvent; installEvent = null; await e.prompt(); render(true); },
    buildInfo: () => download('DC-Counter-build-info.json', JSON.stringify(BUILD_INFO, null, 1), 'application/json'),
    copyPrompt: () => navigator.clipboard.writeText(`I'd like to change my app, DC Counter (version ${BUILD_INFO.version}). It is a plain HTML, CSS and JavaScript app hosted at ${location.href.split('#')[0]}, and its entries sync to a Google Sheet through an Apps Script. Its files are in the GitHub repository behind that address. Read build-info.js first: it holds the requirements, decisions, data format and rules for making changes. If you can't open the address, ask me for the files.\n\nWhat I want to change: `).then(() => toast('Copied. Paste it into a new chat and add your change.')).catch(() => toast('Your browser blocked copying.'))
  };
  main.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.act) acts[d.act]();
    else if (d.edit) form(Store.get(d.edit));
    else if (d.unnone) Store.save({ ...Store.get('none_' + d.unnone), deleted: true }).catch(oops);
    else if (d.tab) { view.tab = d.tab; render(true); }
    else if (d.rmcur) { const s = structuredClone(S()); delete s.currencies[d.rmcur]; delete s.prices[d.rmcur]; if (s.active === d.rmcur) s.active = s.base; saveS(s).then(() => render(true)); }
  });
  main.addEventListener('change', async e => {
    const el = e.target;
    if (el.id === 'year') { view.year = el.value; return render(true); }
    if (el.id === 'file') { const f = el.files[0]; el.value = ''; if (!f) return; try { const r = await Store.restore(JSON.parse(await f.text())); toast(r.added ? `Restored ${plural(r.added, 'entry').replace('entrys', 'entries')}.${r.bad ? ` ${r.bad} couldn’t be read.` : ''}` : 'Nothing was missing.'); } catch (err) { toast(err instanceof SyntaxError ? 'That isn’t a DC Counter backup file.' : err.message); } return; }
    if (view.page === 'settings') { changeSetting(el); if (['sActive', 'sBase'].includes(el.id)) { el.blur(); setTimeout(() => render(true), 60); } }
  });
  main.addEventListener('submit', async e => {
    e.preventDefault();
    if (e.target.id === 'addCur') {
      const c = codeOf($('#nCur').value), r = +$('#nRate').value;
      if (!/^[A-Z]{3}$/.test(c)) return toast('Use a three-letter code, such as THB or USD.');
      if (c === S().base) return toast(`${c} is already your main currency.`);
      if (!(r > 0)) return toast(`Enter what 1 ${c} is worth in ${S().base}.`);
      const s = structuredClone(S()); s.currencies[c] = r; s.prices[c] = s.prices[c] || {}; await saveS(s); render(true);
    }
    if (e.target.id === 'conn') {
      const btn = $('button', e.target), err = $('#cErr'), url = $('#cUrl').value, key = $('#cKey').value; btn.disabled = true; btn.textContent = 'Connecting…'; err.hidden = true;
      try {
        let r = await Store.connect(url, key);
        if (r.conflict) {
          show('<form><h2 id="dlgTitle">This is a different Sheet</h2><p>This device already has entries that came from another Sheet. Connecting will copy them into this one too. If the Sheet belongs to someone else, cancel and use a separate Chrome profile or device.</p><div class="foot"><button type="button" data-x>Cancel</button><button class="go">Copy them and connect</button></div></form>');
          const yes = await new Promise(ok => { $('[data-x]', dlg).onclick = () => { ok(false); dlg.close(); }; $('form', dlg).onsubmit = ev => { ev.preventDefault(); ok(true); dlg.close(); }; dlg.addEventListener('close', () => ok(false), { once: true }); });
          if (!yes) { btn.disabled = false; btn.textContent = 'Connect'; return; }
          r = await Store.connect(url, key, true);
        }
        render(true); toast(r.ok ? 'Connected and synced.' : r.error);
      } catch (x) { err.textContent = x.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Connect'; }
    }
  });
  /* Tooltips: hover on a computer, tap on a phone. */
  const tip = $('#tip'); let tipT;
  const showTip = e => { const el = e.target.closest?.('[data-tip]'); if (!el) { tip.style.opacity = 0; return; } tip.textContent = el.dataset.tip; const r = el.getBoundingClientRect(), w = tip.offsetWidth; tip.style.transform = `translate(${Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2))}px,${Math.max(6, r.top - 38)}px)`; tip.style.opacity = 1; clearTimeout(tipT); tipT = setTimeout(() => tip.style.opacity = 0, 3500); };
  document.addEventListener('pointerover', showTip); document.addEventListener('pointerdown', showTip); addEventListener('scroll', () => tip.style.opacity = 0, { passive: true });

  try { await Store.open(); } catch (err) { main.innerHTML = '<p class="pad">DC Counter can’t save on this device. Private browsing or blocked site data is the usual cause. Open it in a normal Chrome window.</p>'; return; }
  if (!Store.meta.firstRun) await Store.setMeta({ firstRun: Date.now() });
  Store.onChange(() => render()); addEventListener('hashchange', route); addEventListener('offline', () => render()); route(); Store.sync();
  let shownDay = today(); setInterval(() => { if (today() !== shownDay) { shownDay = today(); render(); } }, 30e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  if ('serviceWorker' in navigator) {
    let going = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (going) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
      const offer = w => toast('A new version is ready.', 'Update', () => { going = true; w.postMessage('update'); }, 0);
      if (r.waiting && navigator.serviceWorker.controller) offer(r.waiting);
      r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    }).catch(() => {});
  }
})();

/* DC Counter: data rules and calculations. No screen code here. */
const DC = (() => {
  const SIZES = [150, 250, 330, 500];
  const WHERE = ['Home', 'Work', 'Restaurant', 'On the go', 'Other'];
  const WHY = ['With a meal', 'Craving', 'Tired', 'Social', 'Habit', 'Other'];
  const TYPE = ['Can', 'Bottle', 'Fountain or glass'];
  const SPIRITS = ['Rum', 'Whisky', 'Vodka', 'Gin', 'Brandy', 'Other'];
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const defaults = () => ({
    owner: '', defaultSize: 330, base: 'INR', active: 'INR',
    currencies: { INR: 1 },          // code -> value of 1 unit in the main currency
    prices: { INR: {} },             // code -> { size in ml: price each }
    limits: [{ from: '0000-01-01', ml: 660 }], // history, so old days keep their old limit
    caffeine: 13.9,                  // mg per 100 ml (46 mg per 330 ml)
    cutoff: 3,                       // hour when a new day starts
    updatedAt: 0
  });

  const p2 = n => String(n).padStart(2, '0');
  const localNow = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
  const utc = day => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const addDays = (day, n) => iso(utc(day) + n * 864e5);
  const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const dow = day => (new Date(utc(day)).getUTCDay() + 6) % 7; // 0 = Monday
  const dayOf = (t, cutoff) => +t.slice(11, 13) < cutoff ? addDays(t.slice(0, 10), -1) : t.slice(0, 10);
  const niceDay = (day, year) => `${DOW[dow(day)]} ${+day.slice(8)} ${MON[+day.slice(5, 7) - 1]}${year ? ' ' + day.slice(0, 4) : ''}`;
  const newId = () => 'e_' + Date.now().toString(36) + '_' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('');

  const limitFor = (s, day) => { let ml = s.limits[0].ml; for (const l of s.limits) if (l.from <= day) ml = l.ml; return ml; };
  const setLimit = (s, day, ml) => { s.limits = s.limits.filter(l => l.from < day).concat({ from: day, ml }); };
  const priceFor = (s, cur, ml) => { const v = s.prices[cur] && s.prices[cur][ml]; return v > 0 ? v : null; };
  const vol = e => e.count * e.ml;
  const spend = e => e.price == null ? null : e.price * e.count * (e.rate || 1);
  const validCount = n => Number.isFinite(n) && n >= 0.5 && n <= 50 && Number.isInteger(n * 2);

  const live = list => list.filter(e => !e.deleted);
  const drinksOf = list => live(list).filter(e => e.kind === 'drink').sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : a.createdAt - b.createdAt);
  const inRange = (list, from, to) => list.filter(e => e.day >= from && e.day <= to);

  function sum(drinks, s) {
    const r = { n: 0, ml: 0, mg: 0, spend: 0, priced: 0, logs: drinks.length };
    for (const e of drinks) {
      r.n += e.count; r.ml += vol(e);
      const c = spend(e); if (c != null) { r.spend += c; r.priced++; }
    }
    r.mg = r.ml * s.caffeine / 100;
    return r;
  }

  /* One record per logged day: {n, ml}. A day marked "none" is {n:0}. Unlogged days are absent. */
  function byDay(list) {
    const m = new Map();
    for (const e of live(list)) {
      const d = m.get(e.day) || { n: 0, ml: 0, mixed: 0 };
      if (e.kind === 'drink') { d.n += e.count; d.ml += vol(e); if (e.alcohol) d.mixed += e.count; }
      m.set(e.day, d);
    }
    return m;
  }

  /* Longest and current run of consecutive days that pass test. Unlogged days break a run. */
  function streak(days, test, today) {
    let best = { len: 0, end: null }, run = 0, prev = null; const ends = new Map();
    for (const day of [...days.keys()].sort()) {
      if (!test(days.get(day), day)) { run = 0; prev = day; continue; }
      run = prev && run && diffDays(prev, day) === 1 ? run + 1 : 1;
      prev = day; ends.set(day, run);
      if (run > best.len) best = { len: run, end: day };
    }
    const current = ends.get(today) || (days.has(today) ? 0 : ends.get(addDays(today, -1)) || 0);
    return { best, current, ends };
  }
  const isFree = d => d.n === 0;
  const isLogged = () => true;
  const isWithin = s => (d, day) => d.ml <= limitFor(s, day);

  const group = (drinks, key) => {
    const m = new Map();
    for (const e of drinks) { const k = key(e); if (k) m.set(k, (m.get(k) || 0) + e.count); }
    return [...m].map(([label, v]) => ({ label, v })).sort((a, b) => b.v - a.v);
  };
  const top = m => m.length ? m.reduce((a, b) => b.v > a.v ? b : a) : null;

  function milestones(list, s, today) {
    const drinks = drinksOf(list), days = byDay(list), out = [];
    const add = (group, target, title, date, now, unit) => out.push({ group, target, title, date, now, unit });
    const cum = (group, targets, get, title, unit) => {
      let t = 0, i = 0; const hit = {};
      for (const e of drinks) { t += get(e); while (i < targets.length && t >= targets[i] - 1e-9) hit[targets[i++]] = e.day; }
      for (const x of targets) add(group, x, title(x), hit[x] || null, t, unit);
    };
    cum('Diet Cokes', [1, 10, 25, 50, 100, 200, 300, 365, 500, 750, 1000, 1500, 2000], e => e.count, x => x === 1 ? 'First Diet Coke' : `${x} Diet Cokes`, '');
    cum('Volume', [10, 25, 50, 100, 200, 300, 500], e => vol(e) / 1000, x => `${x} litres`, ' L');
    const runs = (group, targets, test, title) => {
      const st = streak(days, test, today);
      for (const x of targets) {
        let hit = null; for (const [d, n] of [...st.ends].sort()) if (n >= x) { hit = d; break; }
        add(group, x, title(x), hit, st.best.len, ' days');
      }
    };
    runs('Diet Coke-free', [1, 3, 7, 14, 30], isFree, x => x === 1 ? 'First Diet Coke-free day' : `${x} days free in a row`);
    runs('Within your limit', [7, 14, 30, 60, 100, 200, 365], isWithin(s), x => `${x} days in a row within limit`);
    runs('Logging', [7, 30, 100, 200, 365], isLogged, x => `Logged ${x} days in a row`);
    return out;
  }

  const fmt = (n, d = 1) => n.toLocaleString('en-IN', { maximumFractionDigits: d });
  function silly(t, drinks, yearDays) {
    const L = t.ml / 1000, cans = t.ml / 330, metres = cans * 0.115;
    const sugar = t.ml * 0.106; // grams in the same volume of regular cola
    const x = (big, line, how) => ({ big, line, how });
    const vs = (v, thing, how) => v >= 1 ? x(fmt(v, v < 10 ? 1 : 0) + '×', thing, how) : x(fmt(v * 100, v < .1 ? 1 : 0) + '%', 'of ' + thing, how);
    return [
      vs(L / 150, 'a bathtub, filled to a comfortable soak', 'Bath: 150 litres'),
      vs(metres / 72.5, 'the height of Qutub Minar, stacked as 330 ml cans', `Your tower: ${fmt(metres)} m. Qutub Minar: about 72.5 m`),
      vs(metres / 20.12, 'a cricket pitch, laid end to end', 'Pitch: 20.12 m. One can: 11.5 cm tall'),
      x(fmt(t.mg / 95, 1), 'cups of coffee, by caffeine', 'About 95 mg in a cup of brewed coffee'),
      x(fmt(sugar / 4, 0), 'sugar cubes dodged by not picking regular cola', '10.6 g of sugar per 100 ml, 4 g per cube'),
      vs(L / 20, 'a 20-litre office water cooler jug', 'Jug: 20 litres'),
      vs(L / 4.5, 'the weight of a house cat, in liquid', 'Cat: 4.5 kg. One litre: about 1 kg'),
      x(L > 0 && yearDays ? fmt(2.5e6 / (L / yearDays * 365), 0) + ' years' : '–', 'to fill an Olympic pool at this pace', 'Pool: 2.5 million litres')
    ];
  }

  return { SIZES, WHERE, WHY, TYPE, SPIRITS, DOW, MON, defaults, p2, localNow, addDays, diffDays, dow, dayOf, niceDay, newId, limitFor, setLimit, priceFor, vol, spend, validCount, live, drinksOf, inRange, sum, byDay, streak, isFree, isLogged, isWithin, group, top, milestones, silly, fmt };
})();
if (typeof module !== 'undefined') module.exports = DC;

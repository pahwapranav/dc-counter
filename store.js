/* DC Counter: saving on this device, and syncing with the Google Sheet. */
const Store = (() => {
  // Named by folder, so two copies of the app under one web address stay separate.
  const DBNAME = 'dc-counter:' + location.pathname.replace(/[^/]*$/, '');
  let db, entries = new Map(), settings = DC.defaults(), meta = {}, listeners = [], busy = null, again = false, timer;
  const chan = 'BroadcastChannel' in self ? new BroadcastChannel(DBNAME) : null;
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const done = tx => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });

  async function load() {
    const tx = db.transaction(['entries', 'meta']);
    const [es, ks, vs] = await Promise.all([req(tx.objectStore('entries').getAll()), req(tx.objectStore('meta').getAllKeys()), req(tx.objectStore('meta').getAll())]);
    entries = new Map(es.map(e => [e.id, e]));
    meta = Object.fromEntries(ks.map((k, i) => [k, vs[i]]));
    settings = Object.assign(DC.defaults(), meta.settings || {});
  }
  async function open() {
    const r = indexedDB.open(DBNAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('entries', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
    db = await req(r);
    await load();
    if (chan) chan.onmessage = async () => { await load(); emit(); };
    navigator.storage?.persist?.().catch(() => {});
  }
  const emit = () => listeners.forEach(f => f());
  const changed = () => { chan?.postMessage(1); emit(); };

  async function write(list, metaPatch = {}) {
    const tx = db.transaction(['entries', 'meta'], 'readwrite');
    for (const e of list) tx.objectStore('entries').put(e);
    for (const k in metaPatch) metaPatch[k] === undefined ? tx.objectStore('meta').delete(k) : tx.objectStore('meta').put(metaPatch[k], k);
    await done(tx); // only update the screen once the device has really saved it
    for (const e of list) entries.set(e.id, e);
    Object.assign(meta, metaPatch);
    if (metaPatch.settings) settings = Object.assign(DC.defaults(), metaPatch.settings);
    changed();
  }
  const stamp = e => ({ ...e, updatedAt: Math.max(Date.now(), (entries.get(e.id)?.updatedAt || 0) + 1), dirty: 1 });
  const save = async (...list) => { await write(list.map(stamp)); soon(); };
  const saveSettings = async s => { await write([], { settings: { ...s, updatedAt: Math.max(Date.now(), settings.updatedAt + 1) }, settingsDirty: 1 }); soon(); };
  const setMeta = patch => write([], patch);

  /* ---- Sync ---- */
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => sync(), 1200); };
  const strip = ({ dirty, ...e }) => e;
  const pending = () => [...entries.values()].filter(e => e.dirty).length + (meta.settingsDirty ? 1 : 0);

  async function call(conn, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 45000);
    let res, text;
    try {
      // text/plain avoids a preflight request, which Apps Script can't answer.
      res = await fetch(conn.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: conn.key, ...body }), signal: ctl.signal, redirect: 'follow' });
      text = await res.text();
    } catch { throw new Error(navigator.onLine ? 'Couldn’t reach your Sheet. Check the link, and that access is set to Anyone.' : 'You’re offline.'); }
    finally { clearTimeout(t); }
    let out; try { out = JSON.parse(text); } catch { throw new Error('That link answered, but not as the DC Counter script. Check that you copied the web app URL ending in /exec.'); }
    if (!out.ok) throw new Error(out.error || 'The Sheet script reported a problem.');
    return out;
  }

  function sync() {
    if (!meta.conn || !db) return Promise.resolve(false);
    if (busy) { again = true; return busy; }
    busy = run().finally(() => { busy = null; emit(); if (again) { again = false; soon(); } });
    emit(); return busy;
  }
  async function run() {
    try {
      let more = true;
      while (more) {
        const conn = meta.conn, dirty = [...entries.values()].filter(e => e.dirty), batch = dirty.slice(0, 200);
        const sentSettings = settings.updatedAt;
        const out = await call(conn, {
          action: 'sync', storeId: meta.storeId, since: meta.cursor || 0, entries: batch.map(strip),
          settings: meta.settingsDirty ? settings : null, settingsAt: settings.updatedAt,
          build: self.BUILD_INFO && meta.buildSent !== meta.storeId + BUILD_INFO.version ? BUILD_INFO : null
        });
        if (meta.conn !== conn) return false; // disconnected while waiting
        const put = new Map();
        for (const b of batch) { const now = entries.get(b.id); if (now.updatedAt === b.updatedAt) put.set(b.id, strip(now)); }
        for (const e of out.entries) { const mine = entries.get(e.id); if (!mine || e.updatedAt > mine.updatedAt) put.set(e.id, e); }
        const patch = { cursor: out.cursor, lastSync: Date.now(), syncError: undefined };
        if (self.BUILD_INFO) patch.buildSent = meta.storeId + BUILD_INFO.version;
        if (settings.updatedAt === sentSettings) patch.settingsDirty = undefined;
        if (out.settings && out.settings.updatedAt > settings.updatedAt) { patch.settings = out.settings; patch.settingsDirty = undefined; }
        await write([...put.values()], patch);
        more = dirty.length > batch.length;
      }
      return true;
    } catch (err) {
      if (meta.conn) await setMeta({ syncError: err.message });
      return false;
    }
  }
  /* Returns {conflict:true} when this device already holds entries from a different Sheet. */
  async function connect(url, key, force) {
    const conn = { url: url.trim(), key: key.trim() };
    if (!/^https?:\/\/\S+$/.test(conn.url)) throw new Error('Paste the full web app URL, starting with https://');
    if (!conn.key) throw new Error('Paste the key as well.');
    const hello = await call(conn, { action: 'hello' });
    const swap = meta.storeId && meta.storeId !== hello.storeId;
    if (swap && entries.size && !force) return { conflict: true };
    await adopt(conn, hello.storeId);
    await sync();
    return { ok: !meta.syncError, error: meta.syncError, rows: hello.rows };
  }
  const adopt = (conn, storeId) => write([...entries.values()].map(e => ({ ...e, dirty: 1 })), { conn, storeId, cursor: 0, settingsDirty: settings.updatedAt ? 1 : undefined, syncError: undefined });
  const resync = async () => { await adopt(meta.conn, meta.storeId); return sync(); };
  const disconnect = () => setMeta({ conn: undefined, syncError: undefined, lastSync: undefined });

  /* ---- Backup files ---- */
  const backup = () => ({ app: 'DC Counter', format: 1, exportedAt: new Date().toISOString(), settings, entries: [...entries.values()].map(strip), buildInfo: self.BUILD_INFO });
  function clean(e) {
    if (!e || typeof e.id !== 'string' || !/^[\w-]{3,60}$/.test(e.id) || !/^\d{4}-\d\d-\d\d$/.test(e.day) || !Number.isFinite(e.updatedAt)) return null;
    if (e.kind === 'none') return e;
    return e.kind === 'drink' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(e.t) && DC.validCount(e.count) && e.ml > 0 && Number.isFinite(e.ml) && (e.price == null || Number.isFinite(e.price)) ? e : null;
  }
  async function restore(file) {
    if (!file || file.app !== 'DC Counter' || !Array.isArray(file.entries)) throw new Error('That isn’t a DC Counter backup file.');
    const good = file.entries.map(clean).filter(Boolean);
    const add = good.filter(e => { const m = entries.get(e.id); return !m || e.updatedAt > m.updatedAt; }).map(e => ({ ...e, dirty: 1 }));
    const newer = file.settings && file.settings.updatedAt > settings.updatedAt;
    await write(add, newer ? { settings: file.settings, settingsDirty: 1 } : {});
    soon();
    return { added: add.length, bad: file.entries.length - good.length };
  }

  self.addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, 5 * 60e3);

  return { open, save, saveSettings, setMeta, sync, connect, resync, disconnect, backup, restore, pending, onChange: f => listeners.push(f), get entries() { return [...entries.values()]; }, get: id => entries.get(id), get settings() { return settings; }, get meta() { return meta; }, get busy() { return !!busy; } };
})();

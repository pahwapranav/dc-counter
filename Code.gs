/**
 * DC Counter: Google Sheet script, version 1.0.0
 *
 * This runs inside your own Google Sheet and Google account. It receives
 * entries from the DC Counter app and writes them to the Sheet.
 *
 * First time: choose "setup" in the toolbar above, press Run, and copy the
 * key from the Execution log. Then Deploy > New deployment > Web app.
 * The setup guide has every step.
 */
const HEAD = ['ID', 'Status', 'Counts towards', 'Date and time', 'Count', 'Size (ml)', 'Volume (ml)', 'Price each', 'Currency', 'Exchange rate', 'Spend', 'Where', 'Why', 'Type', 'Mixed with alcohol', 'Spirit', 'Measures', 'Added on', 'Last changed', 'Revision', 'App data (do not edit)'];
const COL_REV = 20, COL_DATA = 21;

function setup() {
  tabs_();
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KEY')) p.setProperty('KEY', makeKey_());
  if (!p.getProperty('STORE_ID')) p.setProperty('STORE_ID', Utilities.getUuid());
  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'monthlyBackup'; });
  if (!has) ScriptApp.newTrigger('monthlyBackup').timeBased().onMonthDay(1).atHour(4).create();
  Logger.log('Setup finished. Your DC Counter key is:\n\n' + p.getProperty('KEY') + '\n\nKeep it private.');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('DC Counter')
    .addItem('Show my key', 'showKey')
    .addItem('Make a new key', 'newKey')
    .addItem('Back up now', 'backupNow')
    .addToUi();
}
function showKey() {
  const k = PropertiesService.getScriptProperties().getProperty('KEY');
  SpreadsheetApp.getUi().alert('Your DC Counter key', k || 'Run "setup" in Extensions > Apps Script first.', SpreadsheetApp.getUi().ButtonSet.OK);
}
function newKey() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('Make a new key?', 'The old key stops working. You will need to enter the new one on every device.', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().setProperty('KEY', makeKey_());
  showKey();
}
function makeKey_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); }

function backupNow() { SpreadsheetApp.getUi().alert('Saved to your Google Drive as "' + monthlyBackup() + '".'); }
/** Copies every tab into a new spreadsheet in your Drive. Runs by itself on the 1st of each month. */
function monthlyBackup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const name = 'DC Counter backup ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const copy = SpreadsheetApp.create(name), first = copy.getSheets()[0];
  first.setName('temporary-' + Date.now()); // its default name could clash with one of yours
  ss.getSheets().forEach(function (s) { s.copyTo(copy).setName(s.getName()); });
  copy.deleteSheet(first);
  return name;
}

function tabs_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName('Entries');
  if (!s) {
    s = ss.insertSheet('Entries', 0);
    s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    s.setFrozenRows(1);
    s.hideColumns(COL_REV, 2);
  }
  let c = ss.getSheetByName('Settings');
  if (!c) {
    c = ss.insertSheet('Settings');
    c.getRange(1, 1, 1, 2).setValues([['The app manages this tab. Please don\'t edit it.', '']]);
  }
  let b = ss.getSheetByName('Build info');
  if (!b) b = ss.insertSheet('Build info');
  return { entries: s, settings: c, build: b };
}

function doGet() { return ContentService.createTextOutput('The DC Counter script is running. Paste this page\'s address into the app.'); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    const p = PropertiesService.getScriptProperties();
    const key = p.getProperty('KEY');
    if (!key) out = { ok: false, error: 'The Sheet isn\'t set up yet. Run "setup" in Apps Script.' };
    else if (q.key !== key) out = { ok: false, error: 'The key doesn\'t match. Copy it again from DC Counter > Show my key in your Sheet.' };
    else {
      lock.waitLock(30000); // two devices can't write at the same moment
      out = q.action === 'hello' ? hello_(p) : q.action === 'sync' ? sync_(q, p) : { ok: false, error: 'Unknown request.' };
    }
  } catch (err) {
    out = { ok: false, error: 'Sheet script: ' + err.message };
  } finally { lock.releaseLock(); }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function hello_(p) { return { ok: true, storeId: p.getProperty('STORE_ID'), rows: Math.max(0, tabs_().entries.getLastRow() - 1) }; }

function sync_(q, p) {
  if (q.storeId !== p.getProperty('STORE_ID')) return { ok: false, error: 'This link belongs to a different Sheet. Connect again in Settings.' };
  const t = tabs_(), s = t.entries, last = s.getLastRow();
  const rows = last > 1 ? s.getRange(2, COL_REV, last - 1, 2).getValues() : [];
  const at = {}; // id -> {row, e, rev}
  let rev = Number(p.getProperty('REV') || 0);
  rows.forEach(function (r, i) {
    let e; try { e = JSON.parse(r[1]); } catch (x) { return; }
    at[e.id] = { row: i + 2, e: e, rev: Number(r[0]) || 0 };
    rev = Math.max(rev, Number(r[0]) || 0);
  });
  // A cursor ahead of this Sheet means an older version of it was restored: send everything.
  const since = Number(q.since) > rev ? 0 : Number(q.since) || 0;
  const add = [], sent = {};
  (q.entries || []).forEach(function (e) {
    if (!/^[\w-]{3,60}$/.test(e.id)) return;
    const old = at[e.id];
    if (old && old.e.updatedAt >= e.updatedAt) return; // the latest edit wins
    rev++;
    sent[e.id] = e.updatedAt;
    if (old && old.row) { s.getRange(old.row, 1, 1, HEAD.length).setValues([row_(e, rev)]); at[e.id] = { row: old.row, e: e, rev: rev }; }
    else { add.push(row_(e, rev)); at[e.id] = { row: last + add.length, e: e, rev: rev }; }
  });
  if (add.length) s.getRange(last + 1, 1, add.length, HEAD.length).setValues(add);
  p.setProperty('REV', String(rev));

  let settings = null; const cell = t.settings.getRange(2, 2), raw = cell.getValue();
  const mine = raw ? JSON.parse(raw) : null;
  if (q.settings && (!mine || q.settings.updatedAt > mine.updatedAt)) t.settings.getRange(2, 1, 1, 2).setValues([['App settings', JSON.stringify(q.settings)]]);
  else if (mine && mine.updatedAt > (q.settingsAt || 0)) settings = mine;

  if (q.build) writeBuild_(t.build, q.build);
  const back = Object.keys(at).filter(function (id) { return at[id].rev > since && sent[id] !== at[id].e.updatedAt; }).map(function (id) { return at[id].e; });
  return { ok: true, entries: back, settings: settings, cursor: rev };
}

/** Stops text that starts like a formula from being run by Sheets. */
function text_(v) { v = v == null ? '' : String(v); return /^[=+\-@']/.test(v) ? "'" + v : v; }
function num_(v) { return typeof v === 'number' ? v : ''; }
function row_(e, rev) {
  const drink = e.kind === 'drink', vol = drink ? e.count * e.ml : '';
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const when = function (ms) { return Utilities.formatDate(new Date(ms), tz, 'yyyy-MM-dd HH:mm'); };
  return [e.id, e.deleted ? 'Deleted' : drink ? 'Drink' : 'None that day', text_(e.day), drink ? text_(String(e.t).replace('T', ' ')) : '',
    drink ? num_(e.count) : 0, num_(e.ml), vol, num_(e.price), text_(e.price == null ? '' : e.cur), e.price == null ? '' : num_(e.rate),
    e.price == null || !drink ? '' : e.price * e.count * (e.rate || 1), text_(e.where), text_(e.why), text_(e.type),
    drink ? (e.alcohol ? 'Yes' : 'No') : '', text_(e.spirit), num_(e.measures), when(e.createdAt), when(e.updatedAt), rev, JSON.stringify(e)];
}

function writeBuild_(s, b) {
  const rows = [['DC Counter build info', 'Version ' + b.version]];
  (b.sections || []).forEach(function (sec) { sec.items.forEach(function (it, i) { rows.push([i ? '' : text_(sec.title), text_(it)]); }); });
  s.clear();
  s.getRange(1, 1, rows.length, 2).setValues(rows).setVerticalAlignment('top').setWrap(true);
  s.setColumnWidth(1, 220); s.setColumnWidth(2, 760);
}

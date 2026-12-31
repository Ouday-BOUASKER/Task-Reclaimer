/* Task Reclaimer core: pure helpers with no DOM access, shared by the app (as window.TRCore) and the tests (via require). */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TRCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  const ALL = [0, 1, 2, 3, 4, 5, 6];
  const pad = n => String(n).padStart(2, "0");
  const dow = d => (d.getDay() + 6) % 7; // Monday = 0
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`; };
  const dur = min => { min = Math.round(min); if (min < 60) return min + "m"; const h = Math.floor(min / 60), m = min % 60; return m ? `${h}h ${pad(m)}m` : `${h}h`; };
  const durS = s => dur(s / 60);

  /* ---------- JSON backup parsing ---------- */
  const BACKUP_VERSION = 1;
  const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const safeKey = k => SAFE_ID.test(k) && k !== "__proto__";
  const isObj = o => o && typeof o === "object" && !Array.isArray(o);

  function cleanNumberMap(o, max) {
    const out = {};
    if (isObj(o)) Object.keys(o).forEach(k => { const v = o[k]; if (safeKey(k) && typeof v === "number" && isFinite(v) && v >= 0 && v <= max) out[k] = Math.round(v); });
    return out;
  }
  function cleanTask(t) {
    if (!isObj(t) || typeof t.id !== "string" || !safeKey(t.id) || typeof t.name !== "string") return null;
    const name = t.name.trim().slice(0, 60), budget = Math.round(Number(t.budget));
    if (!name || !(budget >= 1 && budget <= 720)) return null;
    let days = Array.isArray(t.days) ? [...new Set(t.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))] : ALL;
    if (!days.length) days = ALL;
    return { id: t.id, name, budget, days, order: isFinite(t.order) ? t.order : Date.now(), createdAt: isFinite(t.createdAt) ? t.createdAt : Date.now() };
  }
  function cleanDay(d) {
    if (!isObj(d) || typeof d.date !== "string" || !DATE_RE.test(d.date)) return null;
    const [y, m, dd] = d.date.split("-").map(Number), chk = new Date(y, m - 1, dd);
    if (chk.getFullYear() !== y || chk.getMonth() !== m - 1 || chk.getDate() !== dd) return null;
    const names = {};
    if (isObj(d.names)) Object.keys(d.names).forEach(k => { if (safeKey(k) && typeof d.names[k] === "string") names[k] = d.names[k].trim().slice(0, 60); });
    const done = {};
    if (isObj(d.done)) Object.keys(d.done).forEach(k => { if (safeKey(k) && d.done[k]) done[k] = true; });
    return { date: d.date, actual: cleanNumberMap(d.actual, 86400), planned: cleanNumberMap(d.planned, 720), done, names };
  }
  /* Reads untrusted file text and returns clean tasks and days, or throws a message for the user. */
  function parseBackup(text) {
    if (text.length > 5e6) throw new Error("This file is too large to be a Task Reclaimer backup.");
    let o;
    try { o = JSON.parse(text); } catch (e) { throw new Error("This file is not a valid backup (it could not be read as JSON)."); }
    if (!isObj(o) || o.app !== "task-reclaimer") throw new Error("This file is not a Task Reclaimer backup.");
    if (typeof o.version !== "number" || o.version > BACKUP_VERSION) throw new Error("This backup was made by a newer version of the app.");
    if (!Array.isArray(o.tasks) || !Array.isArray(o.days) || o.tasks.length > 500 || o.days.length > 3660) throw new Error("This backup has an unexpected structure.");
    const tasks = o.tasks.map(cleanTask).filter(Boolean), days = o.days.map(cleanDay).filter(Boolean);
    const skipped = (o.tasks.length - tasks.length) + (o.days.length - days.length);
    if (!tasks.length && !days.length) throw new Error("This backup contains no usable tasks or history.");
    return { tasks, days, skipped, exportedAt: typeof o.exportedAt === "string" ? o.exportedAt : "" };
  }

  /* ---------- CSV ---------- */
  const hm = min => Math.floor(min / 60) + ":" + pad(min % 60);
  function csvCell(v, sep, isText) {
    let t = String(v);
    if (isText && /^[=+\-@\t\r]/.test(t)) t = "'" + t; // stop spreadsheets running a task name as a formula
    return (t.includes(sep) || /["\n\r]/.test(t) || t !== t.trim()) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  function buildCsv(rows, sep) {
    const head = ["date", "task", "budget_min", "spent_min", "over_min", "budget_h:mm", "spent_h:mm", "over_h:mm", "done"];
    const lines = [head.join(sep)];
    rows.slice().sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)).forEach(r => {
      const b = Math.round(r.planned / 60), sp = Math.round(r.actual / 60), over = Math.max(0, sp - b);
      lines.push([csvCell(r.date, sep), csvCell(r.name, sep, true), b, sp, over, hm(b), hm(sp), hm(over), r.done ? "yes" : "no"].join(sep));
    });
    return "\ufeff" + lines.join("\r\n") + "\r\n"; // BOM makes Excel read accents as UTF-8
  }

  return { ALL, pad, dow, ymd, esc, clock, dur, durS, BACKUP_VERSION, own, parseBackup, csvCell, buildCsv };
});

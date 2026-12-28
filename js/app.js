/* Task Reclaimer: plan time per task, run a timer, compare budget with actual. */
(() => {
  const DAYN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const ALL = [0, 1, 2, 3, 4, 5, 6];
  const C = 2 * Math.PI * 52;
  const pad = n => String(n).padStart(2, "0");
  const dow = d => (d.getDay() + 6) % 7;
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = s => document.querySelector(s);
  const clone = o => JSON.parse(JSON.stringify(o));
  const clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`; };
  const dur = min => { min = Math.round(min); if (min < 60) return min + "m"; const h = Math.floor(min / 60), m = min % 60; return m ? `${h}h ${pad(m)}m` : `${h}h`; };
  const durS = s => dur(s / 60);
  const ico = {
    play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>',
    pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3.2v11H3.5zM9.3 2.5h3.2v11H9.3z"/></svg>',
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 11.6 2.6 8l1.2-1.2 2.4 2.4 6-6L13.4 4.4z"/></svg>'
  };

  const S = { tasks: new Map(), days: new Map(), running: null, view: "today", editing: null, ready: false };
  let store = null;

  /* ---------- running timer (per device, so it survives a reload) ---------- */
  function loadRunning() {
    try {
      const r = JSON.parse(localStorage.getItem("tr.running") || "null");
      if (r && r.id && r.start) {
        if (Date.now() - r.start > 12 * 3600 * 1000) { localStorage.removeItem("tr.running"); toast("A timer left running for over 12 hours was discarded."); }
        else S.running = r;
      }
    } catch (e) {}
  }
  function saveRunning() {
    try { S.running ? localStorage.setItem("tr.running", JSON.stringify({ id: S.running.id, start: S.running.start, date: S.running.date })) : localStorage.removeItem("tr.running"); } catch (e) {}
  }
  const elapsed = () => S.running ? Math.max(0, Math.round((Date.now() - S.running.start) / 1000)) : 0;


  /* ---------- budget alerts ---------- */
  S.settings = { sound: true, notify: false };
  try { Object.assign(S.settings, JSON.parse(localStorage.getItem("tr.settings") || "{}")); } catch (e) {}
  const saveSettings = () => { try { localStorage.setItem("tr.settings", JSON.stringify(S.settings)); } catch (e) {} };
  const BASE_TITLE = document.title;
  let audioCtx = null;
  function unlockAudio() { // browsers only allow sound after a click or key press
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
  }
  function beep() {
    if (!S.settings.sound || !audioCtx) return;
    try {
      [0, 0.28, 0.56].forEach(off => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + off;
        o.type = "sine"; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        o.connect(g); g.connect(audioCtx.destination); o.start(t0); o.stop(t0 + 0.25);
      });
    } catch (e) {}
  }
  function notify(title, body) {
    if (S.settings.notify && "Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body, tag: "tr-budget" }); } catch (e) {}
    }
  }
  function showAlert(task) {
    const el = $("#alert");
    el.innerHTML = `<div><p class="eyebrow">Budget reached</p><p class="headline" style="font-size:19px">${esc(task.name)}: your ${dur(task.budget)} are used up.</p></div>
      <div class="btns"><button class="btn primary" data-act="stopdone">${ico.check}Finish task</button><button class="btn" data-act="stop">${ico.pause}Pause</button><button class="btn" data-act="dismiss">Keep going</button></div>`;
    el.hidden = false;
  }
  function hideAlert() { S.alert = null; const el = $("#alert"); el.hidden = true; el.innerHTML = ""; document.title = BASE_TITLE; }
  function syncAlert() { if (S.alert && !(S.running && S.running.id === S.alert.id)) hideAlert(); }
  function fireAlert(task) {
    S.alert = { id: task.id };
    showAlert(task); beep();
    document.title = "\u23F0 Time's up: " + task.name;
    if (document.hidden) notify("Budget reached", `${task.name}: your ${dur(task.budget)} are used up.`);
  }
  /* Fires once, when a running task is seen below its budget and then reaches it. A timer already
     past its budget when the page loads stays quiet. */
  function checkBudget() {
    if (!S.running) return;
    const t = S.tasks.get(S.running.id);
    if (!t) return;
    if (spentFor(t.id, S.running.date) < t.budget * 60) { S.running.armed = true; return; }
    if (S.running.armed) { S.running.armed = false; fireAlert(t); }
  }
  function testAlert() {
    unlockAudio();
    if (!S.settings.sound && !S.settings.notify) { toast("Both alerts are switched off."); return; }
    beep(); notify("Task Reclaimer", "This is a test alert.");
    toast("Test alert sent.");
  }
  function initAlertOptions() {
    const snd = $("#opt-sound"), ntf = $("#opt-notify");
    snd.checked = !!S.settings.sound;
    const canNotify = "Notification" in window;
    ntf.checked = canNotify && S.settings.notify && Notification.permission === "granted";
    if (!canNotify) ntf.disabled = true;
    snd.addEventListener("change", () => { S.settings.sound = snd.checked; saveSettings(); if (snd.checked) unlockAudio(); });
    ntf.addEventListener("change", async () => {
      if (!ntf.checked) { S.settings.notify = false; saveSettings(); return; }
      let perm = Notification.permission;
      if (perm === "default") { try { perm = await Notification.requestPermission(); } catch (e) {} }
      S.settings.notify = perm === "granted";
      ntf.checked = S.settings.notify;
      if (!S.settings.notify) toast("Notifications are blocked. Allow them in your browser's site settings.");
      saveSettings();
    });
    $("#opt-test").addEventListener("click", testAlert);
    document.addEventListener("pointerdown", unlockAudio, { once: true });
  }

  /* ---------- storage backends ---------- */
  function localStore() {
    try {
      const d = JSON.parse(localStorage.getItem("tr.data") || "null");
      if (d) { (d.tasks || []).forEach(t => S.tasks.set(t.id, t)); (d.days || []).forEach(x => S.days.set(x.date, x)); }
    } catch (e) {}
    const flush = async () => { try { localStorage.setItem("tr.data", JSON.stringify({ tasks: [...S.tasks.values()], days: [...S.days.values()] })); } catch (e) { toast("This browser would not save your data."); } };
    return { kind: "local", saveTask: flush, removeTask: flush, saveDay: flush };
  }

  /* ---------- JSON backup and restore ---------- */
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
  function downloadBackup() {
    const data = { app: "task-reclaimer", version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tasks: [...S.tasks.values()], days: [...S.days.values()] };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `task-reclaimer-backup-${ymd(new Date())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    try { localStorage.setItem("tr.lastBackup", new Date().toISOString()); } catch (e) {}
    updateBackupInfo(); toast("Backup downloaded.");
  }
  function updateBackupInfo() {
    let last = null;
    try { last = localStorage.getItem("tr.lastBackup"); } catch (e) {}
    $("#backup-info").textContent = last ? "Last backup: " + new Date(last).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) + "." : "No backup yet.";
  }
  let pendingRestore = null;
  async function chooseRestoreFile(file) {
    try { pendingRestore = parseBackup(await file.text()); }
    catch (e) { pendingRestore = null; $("#restore-box").hidden = true; toast(e.message || "Could not read this file."); return; }
    const p = pendingRestore, when = p.exportedAt ? new Date(p.exportedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "unknown date";
    const box = $("#restore-box");
    box.innerHTML = `<p><b>Backup from ${esc(when)}:</b> ${p.tasks.length} task${p.tasks.length === 1 ? "" : "s"} and ${p.days.length} day${p.days.length === 1 ? "" : "s"} of history.${p.skipped ? ` ${p.skipped} invalid entr${p.skipped === 1 ? "y was" : "ies were"} skipped.` : ""}</p>
      <p class="muted"><b>Replace</b> deletes your current data and uses the backup. <b>Merge</b> keeps your current data and adds whatever the backup has that you don't.</p>
      <div class="actions"><button class="btn small primary" data-act="restore-replace">Replace my data</button><button class="btn small" data-act="restore-merge">Merge into my data</button><button class="btn small" data-act="restore-cancel">Cancel</button></div>`;
    box.hidden = false;
  }
  function applyRestore(mode) {
    const p = pendingRestore;
    if (!p) return;
    if (mode === "replace") {
      if (S.running) { S.running = null; saveRunning(); }
      S.tasks = new Map(p.tasks.map(t => [t.id, t]));
      S.days = new Map(p.days.map(d => [d.date, d]));
    } else {
      p.tasks.forEach(t => { if (!S.tasks.has(t.id)) S.tasks.set(t.id, t); });
      p.days.forEach(d => {
        const cur = S.days.get(d.date);
        if (!cur) { S.days.set(d.date, d); return; }
        const m = clone(cur);
        ["actual", "planned", "names", "done"].forEach(k => { m[k] = m[k] || {}; Object.keys(d[k]).forEach(id => { if (!own(m[k], id)) m[k][id] = d[k][id]; }); });
        S.days.set(d.date, m);
      });
    }
    store.saveDay();
    pendingRestore = null; $("#restore-box").hidden = true; $("#restore-file").value = "";
    render(); toast(mode === "replace" ? "Backup restored." : "Backup merged into your data.");
  }
  function initBackup() {
    $("#restore-file").addEventListener("change", e => { const f = e.target.files[0]; if (f) chooseRestoreFile(f); });
    updateBackupInfo();
  }

  /* ---------- model ---------- */
  const isScheduled = (t, wd) => (t.days || ALL).includes(wd);
  function spentFor(id, date) {
    const d = S.days.get(date);
    let s = (d && d.actual && d.actual[id]) || 0;
    if (S.running && S.running.id === id && S.running.date === date) s += elapsed();
    return s;
  }
  const isDone = (id, date) => !!(S.days.get(date) && S.days.get(date).done && S.days.get(date).done[id]);

  function mutateDay(date, fn) {
    const cur = S.days.get(date);
    const d = cur ? clone(cur) : { date, actual: {}, done: {}, planned: {}, names: {} };
    d.actual = d.actual || {}; d.done = d.done || {}; d.planned = d.planned || {}; d.names = d.names || {};
    fn(d);
    const [y, m, dd] = date.split("-").map(Number);
    const wd = dow(new Date(y, m - 1, dd));
    S.tasks.forEach(t => { if (isScheduled(t, wd)) d.planned[t.id] = t.budget; d.names[t.id] = t.name; });
    S.days.set(date, d);
    store.saveDay(d);
    render();
  }
  function startTimer(id) {
    stopTimer();
    unlockAudio();
    S.running = { id, start: Date.now(), date: ymd(new Date()) };
    saveRunning(); render();
  }
  function stopTimer(markDone) {
    if (!S.running) return;
    const r = S.running, sec = elapsed();
    S.running = null; saveRunning();
    mutateDay(r.date, d => { d.actual[r.id] = (d.actual[r.id] || 0) + sec; if (markDone) d.done[r.id] = true; });
  }
  function addMin(id, min) {
    mutateDay(ymd(new Date()), d => { d.actual[id] = Math.max(0, (d.actual[id] || 0) + min * 60); });
  }
  function toggleDone(id) {
    if (S.running && S.running.id === id) { stopTimer(true); return; }
    mutateDay(ymd(new Date()), d => { if (d.done[id]) delete d.done[id]; else d.done[id] = true; });
  }

  function rowInfo(t, date) {
    const spent = spentFor(t.id, date), budget = t.budget * 60, rem = budget - spent, done = isDone(t.id, date);
    let txt, cls;
    if (done) {
      if (rem > 60) { txt = `Done, ${durS(rem)} reclaimed`; cls = "good"; }
      else if (rem >= -60) { txt = "Done on budget"; cls = "good"; }
      else { txt = `Done, ${durS(-rem)} over`; cls = "bad"; }
    } else if (spent === 0) { txt = "Not started"; cls = ""; }
    else if (rem > 60) { txt = `${durS(rem)} left`; cls = "accent"; }
    else if (rem >= -60) { txt = "Budget used"; cls = "warn"; }
    else { txt = `Over by ${durS(-rem)}`; cls = "bad"; }
    return { spent, budget, pct: budget ? Math.min(100, spent / budget * 100) : 0, over: rem < -60, txt, cls, done };
  }

  function todayStats(date, wd) {
    let planned = 0, spent = 0, leak = 0, saved = 0;
    S.tasks.forEach(t => {
      const sc = isScheduled(t, wd), i = rowInfo(t, date);
      if (sc) planned += i.budget;
      spent += i.spent;
      if (sc && i.spent - i.budget > 60) leak += i.spent - i.budget;
      if (sc && i.done && i.budget - i.spent > 60) saved += i.budget - i.spent;
    });
    return { planned, spent, leak, saved };
  }
  function statsHtml(date, wd) {
    const s = todayStats(date, wd);
    return `
      <div class="stat"><div class="eyebrow">Budgeted</div><div class="v">${dur(s.planned / 60)}</div><div class="hint">scheduled today</div></div>
      <div class="stat"><div class="eyebrow">Spent</div><div class="v">${dur(s.spent / 60)}</div><div class="hint">all tasks</div></div>
      <div class="stat ${s.leak ? "bad" : ""}"><div class="eyebrow">Leaked</div><div class="v">${dur(s.leak / 60)}</div><div class="hint">over budget</div></div>
      <div class="stat ${s.saved ? "good" : ""}"><div class="eyebrow">Reclaimed</div><div class="v">${dur(s.saved / 60)}</div><div class="hint">finished early</div></div>`;
  }
  function daysLabel(days) {
    const d = days || ALL;
    if (d.length === 7) return "Every day";
    if (d.length === 5 && [0, 1, 2, 3, 4].every(x => d.includes(x))) return "Weekdays";
    if (d.length === 2 && d.includes(5) && d.includes(6)) return "Weekends";
    return d.slice().sort().map(x => DAYN[x]).join(", ");
  }

  /* ---------- today view ---------- */
  function rowHtml(t, date) {
    const i = rowInfo(t, date), run = S.running && S.running.id === t.id;
    return `
    <li class="row" data-id="${esc(t.id)}" data-running="${run ? 1 : 0}" data-done="${i.done ? 1 : 0}" data-over="${i.over ? 1 : 0}">
      <div class="row-main">
        <button class="play" data-act="toggle" aria-label="${run ? "Pause" : "Start"} ${esc(t.name)}">${run ? ico.pause : ico.play}</button>
        <div><div class="name">${esc(t.name)}</div><div class="meta">${dur(t.budget)} budget · ${esc(daysLabel(t.days))}</div></div>
        <div class="time"><span class="spent">${clock(i.spent)}</span><span class="of">/ ${clock(i.budget)}</span></div>
      </div>
      <div class="bar"><i style="width:${i.pct.toFixed(1)}%"></i></div>
      <div class="row-foot">
        <span class="pill ${i.cls}">${esc(i.txt)}</span>
        <span class="spacer"></span>
        <button class="btn small" data-act="sub5" aria-label="Remove 5 minutes from ${esc(t.name)}">−5m</button>
        <button class="btn small" data-act="add5" aria-label="Add 5 minutes to ${esc(t.name)}">+5m</button>
        <button class="btn small" data-act="done">${ico.check}${i.done ? "Undo" : "Done"}</button>
        <button class="btn small" data-act="edit">Edit</button>
      </div>
    </li>`;
  }
  function nowHtml(date, wd) {
    if (S.running) {
      const t = S.tasks.get(S.running.id);
      const name = t ? t.name : "Removed task";
      const i = t ? rowInfo(t, S.running.date) : { spent: elapsed(), budget: 0, pct: 0, over: false };
      return `
      <section class="panel now" data-id="${esc(S.running.id)}">
        <svg class="ring" viewBox="0 0 120 120" role="img" aria-label="Progress against budget">
          <circle class="ring-bg" cx="60" cy="60" r="52"/>
          <circle class="ring-fg ${i.over ? "over" : ""}" id="ring" cx="60" cy="60" r="52" transform="rotate(-90 60 60)" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - i.pct / 100)).toFixed(1)}"/>
        </svg>
        <div class="now-body">
          <p class="eyebrow">Running now</p>
          <h2>${esc(name)}</h2>
          <p class="clock mono" id="now-clock">${clock(i.spent)}</p>
          <p class="muted" id="now-sub">${i.budget ? `of ${clock(i.budget)} budget today` : "no budget"}</p>
          <div class="btns">
            <button class="btn" data-act="stop">${ico.pause}Pause</button>
            <button class="btn primary" data-act="stopdone">${ico.check}Finish task</button>
          </div>
        </div>
      </section>`;
    }
    const next = [...S.tasks.values()].filter(t => isScheduled(t, wd) && !isDone(t.id, date) && spentFor(t.id, date) === 0).sort((a, b) => (a.order || 0) - (b.order || 0))[0];
    return `
      <section class="panel now idle">
        <div><p class="eyebrow">Clock stopped</p><p class="headline" style="font-size:18px;margin-top:4px">${next ? "Ready when you are." : "Pick a task below to start the clock."}</p></div>
        ${next ? `<button class="btn primary" data-id="${esc(next.id)}" data-act="startnext">${ico.play}Start ${esc(next.name)}</button>` : ""}
      </section>`;
  }
  function renderToday() {
    const v = $("#view");
    if (!S.ready) { v.innerHTML = '<p class="muted">Loading your tasks…</p>'; return; }
    const now = new Date(), date = ymd(now), wd = dow(now);
    const all = [...S.tasks.values()].sort((a, b) => (a.order || 0) - (b.order || 0));
    if (!all.length) {
      v.innerHTML = `
        <section class="panel empty">
          <h2>Start with the tasks you repeat</h2>
          <p class="muted">Add each chore with a time budget, then run a timer while you do it. After a few days the Week tab shows which tasks keep running over, and how much time you won back by finishing early.</p>
          <div class="btns"><button class="btn primary" data-act="example">Load an example routine</button><span class="muted" style="align-self:center">or fill in the form below</span></div>
        </section>`;
      return;
    }
    const sched = all.filter(t => isScheduled(t, wd)), other = all.filter(t => !isScheduled(t, wd));
    const label = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    v.innerHTML = `
      ${nowHtml(date, wd)}
      <div class="stats" id="stats">${statsHtml(date, wd)}</div>
      <div class="stack" style="gap:10px">
        <div class="section-head"><h2>${esc(label)}</h2><span class="muted">${sched.length} scheduled</span></div>
        ${sched.length ? `<ul class="ledger">${sched.map(t => rowHtml(t, date)).join("")}</ul>` : '<p class="muted">Nothing is scheduled for today. Tasks below can still be started.</p>'}
      </div>
      ${other.length ? `<div class="stack" style="gap:10px"><h2>Not scheduled today</h2><ul class="ledger">${other.map(t => rowHtml(t, date)).join("")}</ul></div>` : ""}`;
  }

  function tick() {
    checkBudget();
    if (!S.running || S.view !== "today") return;
    const t = S.tasks.get(S.running.id);
    const date = S.running.date;
    if (!t) return;
    const i = rowInfo(t, date);
    const set = (sel, fn) => { const el = $(sel); if (el) fn(el); };
    set("#now-clock", el => el.textContent = clock(i.spent));
    set("#ring", el => { el.setAttribute("stroke-dashoffset", (C * (1 - i.pct / 100)).toFixed(1)); el.classList.toggle("over", i.over); });
    const li = document.querySelector(`.row[data-id="${CSS.escape(t.id)}"]`);
    if (li) {
      li.dataset.over = i.over ? 1 : 0;
      li.querySelector(".spent").textContent = clock(i.spent);
      li.querySelector(".bar i").style.width = i.pct.toFixed(1) + "%";
      const p = li.querySelector(".pill"); p.textContent = i.txt; p.className = "pill " + i.cls;
    }
    const now = new Date();
    set("#stats", el => el.innerHTML = statsHtml(ymd(now), dow(now)));
  }

  /* ---------- week view ---------- */
  function weekModel() {
    const days = [], now = new Date(), tasks = new Map(), rows = [];
    for (let n = 6; n >= 0; n--) { const d = new Date(now); d.setDate(d.getDate() - n); days.push({ date: ymd(d), label: DAYN[dow(d)], today: n === 0, planned: 0, actual: 0 }); }
    let any = false;
    days.forEach(day => {
      const doc = S.days.get(day.date) || {};
      const actual = Object.assign({}, doc.actual || {});
      if (S.running && S.running.date === day.date) actual[S.running.id] = (actual[S.running.id] || 0) + elapsed();
      const done = doc.done || {}, planned = doc.planned || {}, names = doc.names || {};
      const ids = new Set([...Object.keys(actual).filter(k => actual[k] > 0), ...Object.keys(done)]);
      let p = 0, a = 0;
      ids.forEach(id => {
        const pl = (planned[id] || 0) * 60, ac = actual[id] || 0;
        p += pl; a += ac;
        rows.push({ date: day.date, name: names[id] || (S.tasks.get(id) && S.tasks.get(id).name) || "Removed task", planned: pl, actual: ac, done: !!done[id] });
        const e = tasks.get(id) || { id, name: names[id] || (S.tasks.get(id) && S.tasks.get(id).name) || "Removed task", planned: 0, actual: 0, leak: 0, saved: 0 };
        e.planned += pl; e.actual += ac;
        if (ac - pl > 60) e.leak += ac - pl;
        if (done[id] && pl - ac > 60) e.saved += pl - ac;
        tasks.set(id, e);
      });
      day.planned = p / 60; day.actual = a / 60;
      if (ids.size) any = true;
    });
    return { days, tasks: [...tasks.values()], rows, any };
  }

  /* ---------- CSV export (last 7 days, one row per day and task) ---------- */
  S.csvSep = (1.5).toLocaleString().includes(",") ? ";" : ",";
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
  function exportCsv() {
    const m = weekModel();
    if (!m.rows.length) { toast("Nothing to export yet."); return; }
    const blob = new Blob([buildCsv(m.rows, S.csvSep)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `task-reclaimer_${m.days[0].date}_to_${m.days[6].date}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("CSV downloaded.");
  }
  const short = m => m % 60 === 0 ? (m / 60) + "h" : m >= 60 ? Math.floor(m / 60) + "h" + pad(m % 60) : m + "m";
  function chartSvg(days) {
    const W = 700, H = 250, L = 46, R = 8, T = 12, B = 28;
    const mx = Math.max(0, ...days.map(d => Math.max(d.planned, d.actual)));
    const steps = [10, 15, 30, 60, 120, 180, 240, 360];
    const step = steps.find(s => mx / s <= 5) || 480;
    const top = Math.max(step, Math.ceil(mx / step) * step);
    const pw = W - L - R, ph = H - T - B, gw = pw / days.length, bw = gw * 0.28;
    const y = v => T + ph - (v / top) * ph;
    let g = "";
    for (let v = 0; v <= top; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
    days.forEach((d, i) => {
      const cx = L + gw * i + gw / 2;
      const over = d.actual > d.planned + 1;
      g += `<rect x="${cx - bw - 2}" y="${y(d.planned)}" width="${bw}" height="${Math.max(0, y(0) - y(d.planned))}" rx="3" fill="var(--bar-plan)"><title>${d.label}: budget ${dur(d.planned)}</title></rect>`;
      g += `<rect x="${cx + 2}" y="${y(d.actual)}" width="${bw}" height="${Math.max(0, y(0) - y(d.actual))}" rx="3" fill="${over ? "var(--bad)" : "var(--accent)"}"><title>${d.label}: spent ${dur(d.actual)}</title></rect>`;
      g += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="${d.today ? "today" : ""}">${d.label}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Budget versus actual minutes for each of the last seven days">${g}</svg>`;
  }
  function renderWeek() {
    const v = $("#view");
    if (!S.ready) { v.innerHTML = '<p class="muted">Loading your tasks…</p>'; return; }
    const m = weekModel();
    if (!m.any) {
      v.innerHTML = `<section class="panel empty"><h2>Nothing tracked yet</h2><p class="muted">Start a timer on the Today tab. Each day you work on a task is compared with its budget here, and the tasks that run over show up first.</p></section>`;
      return;
    }
    const tracked = m.tasks.reduce((s, t) => s + t.actual, 0);
    const leak = m.tasks.reduce((s, t) => s + t.leak, 0), saved = m.tasks.reduce((s, t) => s + t.saved, 0);
    const rows = m.tasks.slice().sort((a, b) => b.leak - a.leak || b.actual - a.actual);
    const top = rows[0];
    const head = top && top.leak >= 60
      ? `<b>${esc(top.name)}</b> leaked the most: ${durS(top.leak)} over budget in the last seven days.`
      : "No task ran over its budget in the last seven days.";
    v.innerHTML = `
      <section class="panel" style="display:flex;flex-direction:column;gap:14px"><p class="eyebrow">Last 7 days</p><p class="headline">${head}</p></section>
      <div class="week-grid">
        <div class="stat"><div class="eyebrow">Tracked</div><div class="v">${durS(tracked)}</div><div class="hint">across all tasks</div></div>
        <div class="stat ${leak ? "bad" : ""}"><div class="eyebrow">Leaked</div><div class="v">${durS(leak)}</div><div class="hint">over budget</div></div>
        <div class="stat ${saved ? "good" : ""}"><div class="eyebrow">Reclaimed</div><div class="v">${durS(saved)}</div><div class="hint">finished early</div></div>
      </div>
      <section class="panel" style="display:flex;flex-direction:column;gap:12px">
        <div class="section-head"><h2>Budget and actual by day</h2>
          <div class="legend"><span style="--c:var(--bar-plan)">Budget</span><span style="--c:var(--accent)">Spent</span><span style="--c:var(--bad)">Over budget</span></div></div>
        <div class="chart-scroll">${chartSvg(m.days)}</div>
        <p class="muted" style="font-size:13px">Budget counts only the tasks you worked on or finished that day.</p>
      </section>
      <section class="panel" style="display:flex;flex-direction:column;gap:8px">
        <div class="section-head"><h2>Where the hours went</h2>
          <div class="export"><label class="muted" for="csv-sep">Separator</label>
            <select id="csv-sep"><option value=","${S.csvSep === "," ? " selected" : ""}>Comma</option><option value=";"${S.csvSep === ";" ? " selected" : ""}>Semicolon (Excel in many regions)</option></select>
            <button class="btn small" data-act="export">Export CSV</button></div></div>
        <div class="table-scroll"><table>
          <thead><tr><th>Task</th><th>Budget</th><th>Spent</th><th>Leaked</th><th>Reclaimed</th></tr></thead>
          <tbody>${rows.map(t => `<tr><td>${esc(t.name)}</td><td class="num">${t.planned ? durS(t.planned) : "unplanned"}</td><td class="num">${durS(t.actual)}</td><td class="num ${t.leak ? "bad" : ""}">${t.leak ? "+" + durS(t.leak) : "0m"}</td><td class="num ${t.saved ? "good" : ""}">${t.saved ? "−" + durS(t.saved) : "0m"}</td></tr>`).join("")}</tbody>
        </table></div>
      </section>`;
  }

  /* ---------- editor ---------- */
  function buildEditor() {
    $("#f-days").innerHTML = ALL.map(i => `<label class="chip"><input type="checkbox" value="${i}" checked><span>${DAYN[i]}</span></label>`).join("");
    $("#f-presets").innerHTML = [10, 15, 20, 30, 45, 60, 90].map(m => `<button type="button" class="preset" data-preset="${m}">${m}m</button>`).join("");
  }
  function fillEditor(t) {
    S.editing = t ? t.id : null;
    $("#f-title").textContent = t ? "Edit task" : "Add a task";
    $("#f-save").textContent = t ? "Save changes" : "Add task";
    $("#f-cancel").hidden = !t; $("#f-del").hidden = !t;
    $("#f-del").textContent = "Delete task";
    $("#f-name").value = t ? t.name : "";
    $("#f-budget").value = t ? t.budget : 30;
    const days = t ? (t.days || ALL) : ALL;
    document.querySelectorAll("#f-days input").forEach(c => c.checked = days.includes(Number(c.value)));
    if (t) { $("#editor").scrollIntoView({ behavior: "smooth", block: "center" }); $("#f-name").focus(); }
  }
  function submitTask(e) {
    e.preventDefault();
    const name = $("#f-name").value.trim(), budget = Math.round(Number($("#f-budget").value));
    const days = [...document.querySelectorAll("#f-days input:checked")].map(c => Number(c.value));
    if (!name) { toast("Give the task a name."); return; }
    if (!(budget >= 1 && budget <= 720)) { toast("Budget must be between 1 and 720 minutes."); return; }
    if (!days.length) { toast("Pick at least one day."); return; }
    const old = S.editing && S.tasks.get(S.editing);
    const t = { id: old ? old.id : "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, budget, days, order: old ? old.order : Date.now(), createdAt: old ? old.createdAt : Date.now() };
    S.tasks.set(t.id, t); store.saveTask(t);
    fillEditor(null); render(); toast(old ? "Task updated." : "Task added.");
  }
  let delArmed = false;
  function deleteTask() {
    if (!S.editing) return;
    if (!delArmed) { delArmed = true; $("#f-del").textContent = "Click again to delete"; setTimeout(() => { delArmed = false; if (S.editing) $("#f-del").textContent = "Delete task"; }, 4000); return; }
    delArmed = false;
    const id = S.editing;
    if (S.running && S.running.id === id) stopTimer();
    S.tasks.delete(id); store.removeTask(id);
    fillEditor(null); render(); toast("Task deleted. Past time stays in your history.");
  }
  function loadExamples() {
    const ex = [["Email triage", 20, ALL], ["Marketplace listings", 30, [0, 1, 2, 3, 4]], ["LinkedIn outreach", 25, [0, 1, 2, 3, 4]], ["Social media", 15, ALL], ["Learning block", 45, ALL]];
    ex.forEach(([name, budget, days], i) => {
      const t = { id: "t" + Date.now().toString(36) + i, name, budget, days, order: Date.now() + i, createdAt: Date.now() };
      S.tasks.set(t.id, t); store.saveTask(t);
    });
    render(); toast("Example routine loaded. Edit or delete any task.");
  }

  /* ---------- shell ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $("#toast"); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
  }
  function render() {
    ["today", "week"].forEach(v => $("#tab-" + v).setAttribute("aria-selected", String(S.view === v)));
    $("#editor").hidden = S.view !== "today" || !S.ready;
    $("#alerts").hidden = S.view !== "today" || !S.ready;
    $("#backup").hidden = !S.ready;
    syncAlert();
    S.view === "today" ? renderToday() : renderWeek();
  }

  document.addEventListener("click", e => {
    const p = e.target.closest("[data-preset]");
    if (p) { $("#f-budget").value = p.dataset.preset; return; }
    const b = e.target.closest("[data-act],[data-view]");
    if (!b) return;
    if (b.dataset.view) { S.view = b.dataset.view; render(); return; }
    const holder = b.closest("[data-id]"), id = holder && holder.dataset.id;
    switch (b.dataset.act) {
      case "toggle": (S.running && S.running.id === id) ? stopTimer() : startTimer(id); break;
      case "startnext": startTimer(id); break;
      case "stop": stopTimer(); break;
      case "stopdone": stopTimer(true); break;
      case "add5": addMin(id, 5); break;
      case "sub5": addMin(id, -5); break;
      case "done": toggleDone(id); break;
      case "edit": fillEditor(S.tasks.get(id)); break;
      case "example": loadExamples(); break;
      case "export": exportCsv(); break;
      case "dismiss": hideAlert(); break;
      case "backup": downloadBackup(); break;
      case "restore-pick": $("#restore-file").click(); break;
      case "restore-replace": applyRestore("replace"); break;
      case "restore-merge": applyRestore("merge"); break;
      case "restore-cancel": pendingRestore = null; $("#restore-box").hidden = true; $("#restore-file").value = ""; break;
    }
  });
  document.addEventListener("change", e => { if (e.target.id === "csv-sep") S.csvSep = e.target.value; });
  $("#f").addEventListener("submit", submitTask);
  $("#f-cancel").addEventListener("click", () => fillEditor(null));
  $("#f-del").addEventListener("click", deleteTask);
  setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { tick(); if (S.alert) document.title = BASE_TITLE; } });

  /* ---------- boot ---------- */
  buildEditor();
  initAlertOptions();
  initBackup();
  loadRunning();
  store = localStore();
  S.ready = true;
  $("#foot").textContent = "Your data is saved in this browser only. Nothing is sent to a server.";
  render();
})();

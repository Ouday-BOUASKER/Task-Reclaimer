const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../js/core.js");

test("clock formats seconds as MM:SS or H:MM:SS", () => {
  assert.equal(T.clock(0), "00:00");
  assert.equal(T.clock(65), "01:05");
  assert.equal(T.clock(3600), "1:00:00");
  assert.equal(T.clock(-5), "00:00");
});

test("dur formats minutes and hours", () => {
  assert.equal(T.dur(5), "5m");
  assert.equal(T.dur(60), "1h");
  assert.equal(T.dur(65), "1h 05m");
  assert.equal(T.durS(90), "2m");
});

test("ymd and dow use local dates with Monday as day 0", () => {
  const d = new Date(2026, 11, 28); // Monday 28 Dec 2026
  assert.equal(T.ymd(d), "2026-12-28");
  assert.equal(T.dow(d), 0);
  assert.equal(T.dow(new Date(2026, 11, 27)), 6); // Sunday
});

test("esc escapes HTML", () => {
  assert.equal(T.esc('<b>"x" & \'y\'</b>'), "&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;");
});

test("csvCell quotes, escapes and guards against formulas", () => {
  assert.equal(T.csvCell("plain", ","), "plain");
  assert.equal(T.csvCell("a,b", ","), '"a,b"');
  assert.equal(T.csvCell("a;b", ";"), '"a;b"');
  assert.equal(T.csvCell("a,b", ";"), "a,b");
  assert.equal(T.csvCell('say "hi"', ","), '"say ""hi"""');
  assert.equal(T.csvCell("=SUM(A1)", ",", true), "'=SUM(A1)");
  assert.equal(T.csvCell("-5", ",", false), "-5");
});

test("buildCsv writes BOM, header, rounded minutes, h:mm and sorted rows", () => {
  const rows = [
    { date: "2026-12-22", name: "Zeta", planned: 1200, actual: 1500, done: false },
    { date: "2026-12-21", name: "Café", planned: 1800, actual: 600, done: true },
  ];
  const csv = T.buildCsv(rows, ";");
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines[0], "date;task;budget_min;spent_min;over_min;budget_h:mm;spent_h:mm;over_h:mm;done");
  assert.equal(lines[1], "2026-12-21;Café;30;10;0;0:30;0:10;0:00;yes");
  assert.equal(lines[2], "2026-12-22;Zeta;20;25;5;0:20;0:25;0:05;no");
  assert.equal(lines[3], "");
});

const valid = () => ({
  app: "task-reclaimer", version: 1, exportedAt: "2026-12-28T10:00:00.000Z",
  tasks: [{ id: "t1", name: " Email ", budget: 20, days: [0, 1, 1, 9], order: 1, createdAt: 1 }],
  days: [{ date: "2026-12-21", actual: { t1: 1500 }, planned: { t1: 20 }, done: { t1: true }, names: { t1: "Email" } }],
});

test("parseBackup accepts and cleans a valid backup", () => {
  const r = T.parseBackup(JSON.stringify(valid()));
  assert.equal(r.tasks.length, 1);
  assert.equal(r.tasks[0].name, "Email");
  assert.deepEqual(r.tasks[0].days, [0, 1]);
  assert.equal(r.days[0].actual.t1, 1500);
  assert.equal(r.skipped, 0);
});

test("parseBackup rejects files that are not backups", () => {
  assert.throws(() => T.parseBackup("not json"), /not a valid backup/);
  assert.throws(() => T.parseBackup(JSON.stringify({ app: "other" })), /not a Task Reclaimer backup/);
  assert.throws(() => T.parseBackup(JSON.stringify({ ...valid(), version: 99 })), /newer version/);
  assert.throws(() => T.parseBackup(JSON.stringify({ ...valid(), tasks: "x" })), /unexpected structure/);
  assert.throws(() => T.parseBackup(JSON.stringify({ ...valid(), tasks: [], days: [] })), /no usable/);
  assert.throws(() => T.parseBackup("x".repeat(5e6 + 1)), /too large/);
});

test("parseBackup skips invalid entries and counts them", () => {
  const b = valid();
  b.tasks.push({ id: "bad id", name: "x", budget: 5 }, { id: "t2", name: "x", budget: 99999 }, { id: "t3", name: "", budget: 5 });
  b.days.push({ date: "2026-02-31" }, { date: "nope" });
  const r = T.parseBackup(JSON.stringify(b));
  assert.equal(r.tasks.length, 1);
  assert.equal(r.days.length, 1);
  assert.equal(r.skipped, 5);
});

test("parseBackup ignores prototype-polluting keys and bad numbers", () => {
  const text = '{"app":"task-reclaimer","version":1,"tasks":[{"id":"__proto__","name":"x","budget":5},{"id":"ok","name":"x","budget":5}],' +
    '"days":[{"date":"2026-12-19","actual":{"__proto__":5,"ok":100,"neg":-1,"big":999999},"planned":{},"done":{},"names":{}}]}';
  const r = T.parseBackup(text);
  assert.deepEqual(r.tasks.map(t => t.id), ["ok"]);
  assert.deepEqual(Object.keys(r.days[0].actual), ["ok"]);
  assert.equal({}.ok, undefined);
});

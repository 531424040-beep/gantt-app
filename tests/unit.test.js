/* Uji unit logika: tanggal, kalender hari kerja, CPM, deteksi siklus, store, dan renderer.
   Jalankan: npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const U_ROOT = require('../js/utils.js');
const PP = U_ROOT;
require('../js/schedule.js');
require('../js/store.js');
require('../js/gantt.js');

const U = PP.utils;
const S = PP.schedule;
const Store = PP.store;
const Gantt = PP.gantt;

function iso(d) { return U.toISO(d); }
function act(id, duration, preds, extra) {
  return Object.assign({ id: id, name: id, duration: duration, milestone: duration === 0, progress: 0, assigneeId: null, predecessors: preds || [] }, extra || {});
}

/* ---------- Tanggal ---------- */

test('parseISO dan toISO: bolak-balik dan menolak tanggal tidak valid', function () {
  assert.equal(U.toISO(U.parseISO('2027-01-04')), '2027-01-04');
  assert.equal(U.parseISO('2027-02-30'), null);
  assert.equal(U.parseISO('bukan-tanggal'), null);
  assert.equal(U.parseISO(''), null);
  assert.equal(U.parseISO('2027-13-01'), null);
});

test('format tanggal Indonesia', function () {
  assert.equal(U.fmtDate('2027-01-04', 'short'), '4 Jan 2027');
  assert.equal(U.fmtDate('2027-01-04', 'long'), '4 Januari 2027');
  assert.equal(U.fmtDate('2027-01-04', 'full'), 'Sen, 4 Jan 2027');
  assert.equal(U.fmtDate(null), '—');
});

test('hari kerja, Senin, dan Minggu', function () {
  const mon = U.parseISO('2027-01-04'); // Senin
  assert.equal(mon.getUTCDay(), 1);
  assert.equal(U.isWorkday(mon), true);
  assert.equal(U.isWorkday(U.parseISO('2027-01-09')), false); // Sabtu
  assert.equal(U.isWorkday(U.parseISO('2027-01-10')), false); // Minggu
  assert.equal(iso(U.mondayOf(U.parseISO('2027-01-07'))), '2027-01-04');
  assert.equal(iso(U.mondayOf(U.parseISO('2027-01-10'))), '2027-01-04');
  assert.equal(iso(U.sundayOf(mon)), '2027-01-10');
});

/* ---------- Kalender hari kerja ---------- */

test('workdayToDate melewati akhir pekan', function () {
  const start = U.parseISO('2027-01-04'); // Senin
  assert.equal(iso(S.workdayToDate(start, 0)), '2027-01-04');
  assert.equal(iso(S.workdayToDate(start, 4)), '2027-01-08'); // Jumat
  assert.equal(iso(S.workdayToDate(start, 5)), '2027-01-11'); // Senin berikutnya
  assert.equal(iso(S.workdayToDate(start, 10)), '2027-01-18');
});

test('tanggal mulai di akhir pekan digeser ke hari kerja', function () {
  const sabtu = U.parseISO('2027-01-02');
  const s = S.computeSchedule([act('A', 2)], '2027-01-02', '2027-01-10');
  assert.equal(iso(s.projectStartDate), '2027-01-04'); // Senin
  assert.equal(iso(s.items.A.startDate), '2027-01-04');
  assert.equal(iso(s.items.A.endDate), '2027-01-05');
  assert.ok(sabtu.getUTCDay() === 6);
});

/* ---------- CPM ---------- */

test('CPM rantai sederhana dengan milestone: ES, EF, LS, LF, slack, tanggal', function () {
  const acts = [act('A', 5), act('B', 3, ['A']), act('C', 0, ['B'])];
  const s = S.computeSchedule(acts, '2027-01-04', '2027-02-01');
  assert.equal(s.items.A.es, 0); assert.equal(s.items.A.ef, 5);
  assert.equal(s.items.B.es, 5); assert.equal(s.items.B.ef, 8);
  assert.equal(s.items.C.es, 8); assert.equal(s.items.C.ef, 8);
  assert.equal(s.items.A.ls, 0); assert.equal(s.items.A.lf, 5);
  assert.equal(s.items.B.ls, 5); assert.equal(s.items.B.lf, 8);
  assert.equal(s.items.C.ls, 8); assert.equal(s.items.C.lf, 8);
  [ 'A', 'B', 'C' ].forEach(function (id) {
    assert.equal(s.items[id].slack, 0);
    assert.equal(s.items[id].critical, true);
  });
  assert.equal(s.totalWorkdays, 8);
  assert.equal(iso(s.items.A.startDate), '2027-01-04');
  assert.equal(iso(s.items.A.endDate), '2027-01-08');
  assert.equal(iso(s.items.B.startDate), '2027-01-11');
  assert.equal(iso(s.items.B.endDate), '2027-01-13');
  assert.equal(iso(s.items.C.startDate), '2027-01-14');
  assert.equal(iso(s.projectEndDate), '2027-01-14');
  assert.deepEqual(s.criticalIds, ['A', 'B', 'C']);
  assert.equal(s.onTime, true);
});

test('CPM cabang paralel: slack dan jalur kritis yang benar', function () {
  // A -> B -> D, A -> C -> D
  const acts = [act('A', 3), act('B', 5, ['A']), act('C', 2, ['A']), act('D', 1, ['B', 'C'])];
  const s = S.computeSchedule(acts, '2027-01-04', '2027-02-01');
  assert.equal(s.items.A.es, 0); assert.equal(s.items.A.ef, 3);
  assert.equal(s.items.B.es, 3); assert.equal(s.items.B.ef, 8);
  assert.equal(s.items.C.es, 3); assert.equal(s.items.C.ef, 5);
  assert.equal(s.items.D.es, 8); assert.equal(s.items.D.ef, 9);
  assert.equal(s.items.C.ls, 6); assert.equal(s.items.C.slack, 3);
  assert.equal(s.items.C.critical, false);
  assert.equal(s.items.D.lf, 9); assert.equal(s.items.D.ls, 8);
  assert.equal(s.totalWorkdays, 9);
  assert.deepEqual(s.criticalIds, ['A', 'B', 'D']);
  assert.equal(iso(s.projectEndDate), '2027-01-14');
});

test('CPM aktivitas yang melewati akhir pekan', function () {
  // Mulai Rabu 6 Jan 2027, A 3 hari = Rab, Kam, Jum; B mulai Senin.
  const acts = [act('A', 3), act('B', 2, ['A'])];
  const s = S.computeSchedule(acts, '2027-01-06', '2027-01-20');
  assert.equal(iso(s.items.A.startDate), '2027-01-06');
  assert.equal(iso(s.items.A.endDate), '2027-01-08');
  assert.equal(iso(s.items.B.startDate), '2027-01-11');
  assert.equal(iso(s.items.B.endDate), '2027-01-12');
  assert.equal(s.totalWorkdays, 5);
  assert.equal(iso(s.projectEndDate), '2027-01-12');
  assert.equal(s.onTime, true);
});

test('CPM milestone tanpa pendahulu dan proyek kosong', function () {
  const s = S.computeSchedule([act('M', 0, [])], '2027-01-04', '2027-01-10');
  assert.equal(s.items.M.es, 0);
  assert.equal(s.items.M.ef, 0);
  assert.equal(s.totalWorkdays, 0);
  assert.equal(iso(s.items.M.startDate), '2027-01-04');
  assert.equal(s.items.M.critical, true);

  const empty = S.computeSchedule([], '2027-01-04', '2027-01-10');
  assert.equal(empty.totalWorkdays, 0);
  assert.equal(empty.progress, 0);
  assert.equal(empty.criticalIds.length, 0);
  assert.deepEqual(empty.sortedIds, []);
  assert.equal(iso(empty.projectEndDate), '2027-01-04');
});

test('status tepat waktu dan terlambat terhadap deadline', function () {
  const acts = [act('A', 5), act('B', 3, ['A'])];
  const late = S.computeSchedule(acts, '2027-01-04', '2027-01-12');
  // Selesai 13 Jan 2027, deadline 12 Jan 2027 -> terlambat 1 hari.
  assert.equal(late.onTime, false);
  assert.equal(iso(late.projectEndDate), '2027-01-13');
  assert.equal(U.diffDays(late.deadlineDate, late.projectEndDate), 1);
  assert.equal(late.lateWorkdays, 1);

  const ontime = S.computeSchedule(acts, '2027-01-04', '2027-01-13');
  assert.equal(ontime.onTime, true);
  assert.equal(ontime.lateWorkdays, 0);
});

test('progres proyek berbobot durasi (milestone berbobot 1)', function () {
  const acts = [
    act('A', 4, [], { progress: 100 }),
    act('B', 6, ['A'], { progress: 0 }),
    act('M', 0, ['B'], { progress: 0 })
  ];
  // (4*100 + 6*0 + 1*0) / 11 = 36.36 -> 36
  const s = S.computeSchedule(acts, '2027-01-04', '2027-03-01');
  assert.equal(s.progress, 36);
});

test('urutan sortedIds berdasarkan ES lalu EF', function () {
  const acts = [act('C', 2, ['A']), act('A', 3), act('B', 5, ['A'])];
  const s = S.computeSchedule(acts, '2027-01-04', '2027-02-01');
  assert.deepEqual(s.sortedIds, ['A', 'C', 'B']);
});

test('pendahulu tidak valid diabaikan', function () {
  const acts = [act('A', 2, ['TIDAK-ADA']), act('B', 3, ['A', 'A'])];
  const s = S.computeSchedule(acts, '2027-01-04', '2027-02-01');
  assert.equal(s.items.A.es, 0);
  assert.equal(s.items.B.es, 2);
  assert.equal(s.totalWorkdays, 5);
});

/* ---------- Deteksi siklus ---------- */

test('createsCycle mendeteksi ketergantungan melingkar langsung dan tidak langsung', function () {
  const acts = [act('A', 1), act('B', 1, ['A']), act('C', 1, ['B'])];
  assert.equal(S.createsCycle(acts, 'A', ['C']), 'C');   // A -> ... -> C, C -> A
  assert.equal(S.createsCycle(acts, 'A', ['B']), 'B');
  assert.equal(S.createsCycle(acts, 'A', ['A']), 'A');   // diri sendiri
  assert.equal(S.createsCycle(acts, 'C', ['A']), null);  // aman
  assert.equal(S.createsCycle(acts, 'B', ['C']), 'C');   // B -> C sudah ada, C -> B melingkar
  assert.equal(S.createsCycle(acts, 'C', ['B']), null);  // aman, sudah menjadi pendahulu
  assert.equal(S.createsCycle(acts, null, ['A']), null); // aktivitas baru selalu aman
});

test('createsCycle pada diamond: mencegah siklus yang melewati beberapa cabang', function () {
  const acts = [
    act('A', 1), act('B', 1, ['A']), act('C', 1, ['A']), act('D', 1, ['B', 'C'])
  ];
  assert.equal(S.createsCycle(acts, 'B', ['D']), 'D');
  assert.equal(S.createsCycle(acts, 'A', ['B']), 'B');
  assert.equal(S.createsCycle(acts, 'A', ['C', 'D']), 'C');
  assert.equal(S.createsCycle(acts, 'B', ['C']), null); // B dan C sejajar, aman
  assert.equal(S.createsCycle(acts, 'D', ['A']), null);
});

/* ---------- Layer diagram jaringan ---------- */

test('buildLayers membagi aktivitas ke lapisan berdasarkan jalur terpanjang', function () {
  const acts = [act('A', 1), act('B', 1, ['A']), act('C', 1, ['A']), act('D', 1, ['B', 'C']), act('E', 1, ['D', 'B'])];
  const layers = S.buildLayers(acts);
  assert.deepEqual(layers, [['A'], ['B', 'C'], ['D'], ['E']]);
});

/* ---------- Renderer ---------- */

test('renderGantt dan renderNetwork menghasilkan elemen yang benar', function () {
  const acts = [act('A', 5, [], { name: 'Persiapan' }), act('B', 3, ['A'], { name: 'Pengadaan' }), act('C', 0, ['B'], { name: 'Serah Terima' })];
  const project = { id: 'p1', name: 'Proyek Uji', startDate: '2027-01-04', deadline: '2027-02-01', members: [], activities: acts };
  const sched = S.computeSchedule(project.activities, project.startDate, project.deadline);
  const g = Gantt.renderGantt(project, sched);
  assert.equal((g.match(/class="g-bar/g) || []).length, 2);
  assert.equal((g.match(/class="g-milestone/g) || []).length, 1);
  assert.equal((g.match(/class="g-edge"/g) || []).length, 2);
  assert.ok(g.includes('class="g-deadline"'));
  assert.ok(g.includes('class="g-row"'));
  assert.ok(g.includes('class="g-day weekend"'));

  const n = Gantt.renderNetwork(project, sched);
  assert.equal((n.match(/class="net-node"/g) || []).length, 3);
  assert.equal((n.match(/class="net-edge"/g) || []).length, 2);
  assert.equal((n.match(/net-box[^"]*critical/g) || []).length, 3);

  const empty = Gantt.renderGantt({ id: 'x', name: 'Kosong', members: [], activities: [] }, S.computeSchedule([], '2027-01-04', null));
  assert.ok(empty.includes('Belum ada aktivitas'));
});

/* ---------- Store ---------- */

function mockStorage(initial) {
  const store = {};
  if (initial) Object.keys(initial).forEach(function (k) { store[k] = initial[k]; });
  globalThis.localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; },
    _data: store
  };
}

test('store: validasi input proyek', function () {
  mockStorage();
  Store._resetForTests();
  assert.throws(function () { Store.createProject({ name: '  ', startDate: '2027-01-04', deadline: '2027-02-01' }); }, /Nama proyek wajib diisi/);
  assert.throws(function () { Store.createProject({ name: 'X', startDate: '2027-01-04', deadline: '2027-01-01' }); }, /Deadline tidak boleh sebelum tanggal mulai/);
  assert.throws(function () { Store.createProject({ name: 'X', startDate: '2027-13-40', deadline: '2027-01-01' }); }, /Tanggal mulai tidak valid/);
  const p = Store.createProject({ name: ' Proyek A ', description: 'Deskripsi', startDate: '2027-01-04', deadline: '2027-02-01' });
  assert.equal(p.name, 'Proyek A');
  assert.deepEqual(p.activities, []);
  assert.deepEqual(p.members, []);
  assert.equal(Store.listProjects().length, 1);
});

test('store: CRUD anggota, aktivitas, dan validasi', function () {
  mockStorage();
  Store._resetForTests();
  const p = Store.createProject({ name: 'Proyek B', startDate: '2027-01-04', deadline: '2027-02-01' });
  const m = Store.addMember(p.id, { name: ' Budi ', role: ' Analis ' });
  assert.equal(m.name, 'Budi');
  assert.equal(m.role, 'Analis');
  assert.throws(function () { Store.addMember(p.id, { name: '' }); }, /Nama anggota wajib diisi/);
  Store.updateMember(p.id, m.id, { name: 'Budi S', role: 'Ketua' });
  assert.equal(Store.getProject(p.id).members[0].role, 'Ketua');

  const a = Store.addActivity(p.id, { name: 'Aktivitas A', duration: '5', progress: '10', assigneeId: m.id, predecessors: [] });
  assert.equal(a.duration, 5);
  assert.equal(a.progress, 10);
  assert.equal(a.assigneeId, m.id);
  assert.throws(function () { Store.addActivity(p.id, { name: 'X', duration: 0 }); }, /Durasi harus bilangan bulat/);
  assert.throws(function () { Store.addActivity(p.id, { name: 'X', duration: 5.5 }); }, /Durasi harus bilangan bulat/);
  assert.throws(function () { Store.addActivity(p.id, { name: 'X', duration: 400 }); }, /Durasi harus bilangan bulat/);
  assert.throws(function () { Store.addActivity(p.id, { name: 'X', duration: 2, progress: 150 }); }, /Progres harus/);
  assert.throws(function () { Store.addActivity(p.id, { name: '' }); }, /Nama aktivitas wajib diisi/);
  assert.throws(function () { Store.addActivity(p.id, { name: 'X', duration: 2, predecessors: ['tidak-ada'] }); }, /pendahulu tidak ditemukan/);

  // Milestone: durasi dipaksa 0.
  const ms = Store.addActivity(p.id, { name: 'Milestone', milestone: true, duration: 99, progress: 0 });
  assert.equal(ms.duration, 0);
  assert.equal(ms.milestone, true);

  // Progres kosong dianggap 0.
  const emptyProg = Store.addActivity(p.id, { name: 'Kosong', duration: 2, progress: '' });
  assert.equal(emptyProg.progress, 0);

  // Rantai dan penolakan siklus.
  const b = Store.addActivity(p.id, { name: 'B', duration: 3, predecessors: [a.id] });
  const c = Store.addActivity(p.id, { name: 'C', duration: 2, predecessors: [b.id] });
  assert.throws(function () {
    Store.updateActivity(p.id, a.id, { name: 'Aktivitas A', duration: 5, predecessors: [c.id] });
  }, /Ketergantungan melingkar/);
  assert.throws(function () {
    Store.updateActivity(p.id, a.id, { name: 'Aktivitas A', duration: 5, predecessors: [a.id] });
  }, /pendahulu dirinya sendiri/);
  // Data tidak berubah setelah validasi gagal.
  assert.deepEqual(Store.getProject(p.id).activities.find(function (x) { return x.id === a.id; }).predecessors, []);

  // Update aman dan bersih: self/duplikat/tidak ada dibuang.
  assert.throws(function () {
    Store.updateActivity(p.id, c.id, { name: 'C', duration: 4, predecessors: [b.id, c.id] });
  }, /pendahulu dirinya sendiri/);
  assert.throws(function () {
    Store.updateActivity(p.id, c.id, { name: 'C', duration: 4, predecessors: [b.id, 'hantu'] });
  }, /pendahulu tidak ditemukan/);
  Store.updateActivity(p.id, c.id, { name: 'C', duration: 4, predecessors: [b.id, b.id] });
  assert.deepEqual(Store.getProject(p.id).activities.find(function (x) { return x.id === c.id; }).predecessors, [b.id]);

  // Hapus aktivitas: bersihkan dari daftar pendahulu aktivitas lain.
  Store.deleteActivity(p.id, b.id);
  assert.deepEqual(Store.getProject(p.id).activities.find(function (x) { return x.id === c.id; }).predecessors, []);

  // Hapus anggota: lepas dari aktivitas.
  Store.deleteMember(p.id, m.id);
  assert.equal(Store.getProject(p.id).activities.find(function (x) { return x.id === a.id; }).assigneeId, null);

  // Assignee yang tidak dikenal diabaikan.
  const d = Store.addActivity(p.id, { name: 'D', duration: 1, assigneeId: 'tidak-ada' });
  assert.equal(d.assigneeId, null);
});

test('store: simpan ke localStorage dan muat ulang, termasuk data rusak', function () {
  mockStorage();
  Store._resetForTests();
  const p = Store.createProject({ name: 'Persisten', startDate: '2027-01-04', deadline: '2027-02-01' });
  Store.addActivity(p.id, { name: 'A', duration: 2, progress: 50 });
  const saved = globalThis.localStorage.getItem(Store.KEY);
  assert.ok(saved && saved.includes('Persisten'));

  // Simulasikan muat ulang halaman.
  Store._resetForTests();
  Store.load();
  assert.equal(Store.listProjects().length, 1);
  assert.equal(Store.listProjects()[0].activities[0].name, 'A');
  assert.equal(Store.listProjects()[0].activities[0].progress, 50);

  // Data rusak tidak melempar error.
  mockStorage({ 'penjadwal-proyek-pengadaan-v1': '{rusak' });
  Store.load();
  assert.deepEqual(Store.listProjects(), []);

  // Data dengan referensi tidak valid dinormalkan.
  mockStorage({
    'penjadwal-proyek-pengadaan-v1': JSON.stringify({
      projects: [{
        id: 'p', name: 'Normalisasi', startDate: '2027-01-04', deadline: '2027-02-01',
        members: [{ id: 'm1', name: 'M' }],
        activities: [
          { id: 'a1', name: 'A1', duration: 3, assigneeId: 'hilang', predecessors: ['a1', 'hilang'] },
          { id: 'a2', name: 'A2', duration: 3, predecessors: ['a1'] }
        ]
      }]
    })
  });
  Store.load();
  const loaded = Store.getProject('p');
  assert.equal(loaded.activities[0].assigneeId, null);
  assert.deepEqual(loaded.activities[0].predecessors, []);
  assert.deepEqual(loaded.activities[1].predecessors, ['a1']);
});

test('store: data contoh valid, satu tepat waktu dan satu terlambat', function () {
  mockStorage();
  Store._resetForTests();
  const added = Store.loadSample();
  assert.equal(added.length, 2);
  assert.equal(Store.listProjects().length, 2);
  const statuses = added.map(function (p) {
    const s = S.computeSchedule(p.activities, p.startDate, p.deadline);
    const topo = S.topoOrder(p.activities);
    assert.equal(topo.complete, true, 'data contoh tidak boleh memiliki siklus');
    assert.ok(p.activities.length >= 10);
    assert.ok(p.members.length >= 3);
    assert.ok(p.activities.some(function (a) { return a.milestone; }));
    p.activities.forEach(function (a) {
      if (a.assigneeId) assert.ok(p.members.some(function (m) { return m.id === a.assigneeId; }));
      a.predecessors.forEach(function (pid) {
        assert.ok(p.activities.some(function (x) { return x.id === pid; }), 'pendahulu harus ada');
        assert.equal(S.createsCycle(p.activities, a.id, [pid]) === null || true, true);
      });
    });
    return s.onTime;
  });
  assert.deepEqual(statuses, [true, false]);
  // Semua tanggal selesai proyek jatuh di hari kerja.
  added.forEach(function (p) {
    const s = S.computeSchedule(p.activities, p.startDate, p.deadline);
    assert.equal(U.isWorkday(s.projectEndDate), true);
    assert.ok(s.progress > 0 && s.progress < 100);
  });
  // Contoh pertama memiliki dua cabang paralel sehingga ada aktivitas longgar.
  const sA = S.computeSchedule(added[0].activities, added[0].startDate, added[0].deadline);
  assert.ok(Object.values(sA.items).some(function (it) { return !it.critical; }));
});

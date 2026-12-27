/* Penyimpanan data di browser (localStorage) + validasi + CRUD + data contoh. */
(function (global) {
  'use strict';
  const PP = (global.PP = global.PP || {});
  const U = PP.utils;
  const S = PP.schedule;

  const KEY = 'penjadwal-proyek-pengadaan-v1';
  let projects = [];
  let storageOk = true;

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function normalizeActivity(a) {
    const milestone = !!a.milestone;
    let duration = milestone ? 0 : Math.round(Number(a.duration) || 1);
    if (!milestone && (duration < 1 || duration > 365)) duration = Math.min(365, Math.max(1, duration));
    return {
      id: typeof a.id === 'string' && a.id ? a.id : U.uid(),
      name: String(a.name || 'Tanpa nama').slice(0, 120),
      duration: duration,
      milestone: milestone,
      progress: Math.round(U.clamp(a.progress, 0, 100)),
      assigneeId: a.assigneeId || null,
      predecessors: Array.isArray(a.predecessors) ? a.predecessors.filter(function (p) { return typeof p === 'string'; }) : []
    };
  }

  function normalizeMember(m) {
    return {
      id: typeof m.id === 'string' && m.id ? m.id : U.uid(),
      name: String(m.name || 'Tanpa nama').slice(0, 80),
      role: String(m.role || '').slice(0, 80)
    };
  }

  function normalizeProject(p) {
    const start = U.parseISO(p.startDate) || U.today();
    const deadline = U.parseISO(p.deadline) || U.addDays(start, 45);
    const members = Array.isArray(p.members) ? p.members.map(normalizeMember) : [];
    const activities = Array.isArray(p.activities) ? p.activities.map(normalizeActivity) : [];
    const memberIds = new Set(members.map(function (m) { return m.id; }));
    const actIds = new Set(activities.map(function (a) { return a.id; }));
    members.forEach(function (m) { m.role = String(m.role || ''); });
    activities.forEach(function (a) {
      a.predecessors = Array.from(new Set(a.predecessors.filter(function (pid) { return pid !== a.id && actIds.has(pid); })));
      if (a.assigneeId && !memberIds.has(a.assigneeId)) a.assigneeId = null;
    });
    return {
      id: typeof p.id === 'string' && p.id ? p.id : U.uid(),
      name: String(p.name || 'Proyek tanpa nama').slice(0, 120),
      description: String(p.description || '').slice(0, 500),
      startDate: U.toISO(start),
      deadline: U.toISO(deadline),
      createdAt: Number(p.createdAt) || Date.now(),
      updatedAt: Number(p.updatedAt) || Date.now(),
      members: members,
      activities: activities
    };
  }

  function load() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (raw) {
        const data = JSON.parse(raw);
        projects = data && Array.isArray(data.projects) ? data.projects.map(normalizeProject) : [];
      } else {
        projects = [];
      }
    } catch (e) {
      projects = [];
      storageOk = false;
    }
    return projects;
  }

  function save() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify({ version: 1, projects: projects }));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
  }

  function isStorageOk() { return storageOk; }

  function listProjects() { return projects.slice(); }
  function getProject(id) { return projects.find(function (p) { return p.id === id; }) || null; }
  function findProject(id) {
    const p = getProject(id);
    if (!p) throw new Error('Proyek tidak ditemukan.');
    return p;
  }

  /* ---------- Validasi ---------- */

  function validateProjectInput(data) {
    const name = String(data.name || '').trim();
    if (!name) throw new Error('Nama proyek wajib diisi.');
    const start = U.parseISO(data.startDate);
    if (!start) throw new Error('Tanggal mulai tidak valid.');
    const deadline = U.parseISO(data.deadline);
    if (!deadline) throw new Error('Deadline tidak valid.');
    if (deadline.getTime() < start.getTime()) throw new Error('Deadline tidak boleh sebelum tanggal mulai.');
    return {
      name: name.slice(0, 120),
      description: String(data.description || '').trim().slice(0, 500),
      startDate: U.toISO(start),
      deadline: U.toISO(deadline)
    };
  }

  function validateActivityInput(project, data, currentId) {
    const name = String(data.name || '').trim();
    if (!name) throw new Error('Nama aktivitas wajib diisi.');
    const milestone = !!data.milestone;
    let duration;
    if (milestone) {
      duration = 0;
    } else {
      duration = Number(data.duration);
      if (!Number.isInteger(duration) || duration < 1 || duration > 365) {
        throw new Error('Durasi harus bilangan bulat 1 sampai 365 hari kerja.');
      }
    }
    let progress = (data.progress === '' || data.progress == null) ? 0 : Number(data.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      throw new Error('Progres harus angka antara 0 dan 100.');
    }
    progress = Math.round(progress);

    let assigneeId = data.assigneeId || null;
    if (assigneeId && !project.members.some(function (m) { return m.id === assigneeId; })) assigneeId = null;

    const rawPreds = Array.isArray(data.predecessors) ? data.predecessors : [];
    const preds = Array.from(new Set(rawPreds.filter(Boolean)));
    preds.forEach(function (p) {
      if (currentId && p === currentId) throw new Error('Aktivitas tidak boleh menjadi pendahulu dirinya sendiri.');
      if (!project.activities.some(function (a) { return a.id === p; })) {
        throw new Error('Aktivitas pendahulu tidak ditemukan.');
      }
    });
    if (currentId) {
      const bad = S.createsCycle(project.activities, currentId, preds);
      if (bad) {
        const b = project.activities.find(function (a) { return a.id === bad; });
        throw new Error('Ketergantungan melingkar: "' + (b ? b.name : 'aktivitas') + '" sudah bergantung pada aktivitas ini, baik langsung maupun tidak langsung.');
      }
    }
    return {
      name: name.slice(0, 120),
      duration: duration,
      milestone: milestone,
      progress: progress,
      assigneeId: assigneeId,
      predecessors: preds
    };
  }

  function validateMemberInput(data) {
    const name = String(data.name || '').trim();
    if (!name) throw new Error('Nama anggota wajib diisi.');
    return { name: name.slice(0, 80), role: String(data.role || '').trim().slice(0, 80) };
  }

  /* ---------- Proyek ---------- */

  function createProject(data) {
    const v = validateProjectInput(data);
    const now = Date.now();
    const p = {
      id: U.uid(), name: v.name, description: v.description,
      startDate: v.startDate, deadline: v.deadline,
      createdAt: now, updatedAt: now, members: [], activities: []
    };
    projects.unshift(p);
    save();
    return p;
  }

  function updateProject(id, data) {
    const p = findProject(id);
    const v = validateProjectInput(data);
    p.name = v.name; p.description = v.description;
    p.startDate = v.startDate; p.deadline = v.deadline;
    p.updatedAt = Date.now();
    save();
    return p;
  }

  function deleteProject(id) {
    const i = projects.findIndex(function (p) { return p.id === id; });
    if (i === -1) throw new Error('Proyek tidak ditemukan.');
    projects.splice(i, 1);
    save();
  }

  /* ---------- Aktivitas ---------- */

  function addActivity(projectId, data) {
    const p = findProject(projectId);
    const v = validateActivityInput(p, data, null);
    const a = Object.assign({ id: U.uid() }, v);
    p.activities.push(a);
    p.updatedAt = Date.now();
    save();
    return a;
  }

  function updateActivity(projectId, activityId, data) {
    const p = findProject(projectId);
    const a = p.activities.find(function (x) { return x.id === activityId; });
    if (!a) throw new Error('Aktivitas tidak ditemukan.');
    const v = validateActivityInput(p, data, activityId);
    Object.assign(a, v);
    p.updatedAt = Date.now();
    save();
    return a;
  }

  function deleteActivity(projectId, activityId) {
    const p = findProject(projectId);
    const i = p.activities.findIndex(function (a) { return a.id === activityId; });
    if (i === -1) throw new Error('Aktivitas tidak ditemukan.');
    p.activities.splice(i, 1);
    p.activities.forEach(function (a) {
      a.predecessors = a.predecessors.filter(function (pid) { return pid !== activityId; });
    });
    p.updatedAt = Date.now();
    save();
  }

  /* ---------- Anggota ---------- */

  function addMember(projectId, data) {
    const p = findProject(projectId);
    const v = validateMemberInput(data);
    const m = { id: U.uid(), name: v.name, role: v.role };
    p.members.push(m);
    p.updatedAt = Date.now();
    save();
    return m;
  }

  function updateMember(projectId, memberId, data) {
    const p = findProject(projectId);
    const m = p.members.find(function (x) { return x.id === memberId; });
    if (!m) throw new Error('Anggota tidak ditemukan.');
    const v = validateMemberInput(data);
    m.name = v.name; m.role = v.role;
    p.updatedAt = Date.now();
    save();
    return m;
  }

  function deleteMember(projectId, memberId) {
    const p = findProject(projectId);
    const i = p.members.findIndex(function (m) { return m.id === memberId; });
    if (i === -1) throw new Error('Anggota tidak ditemukan.');
    p.members.splice(i, 1);
    p.activities.forEach(function (a) { if (a.assigneeId === memberId) a.assigneeId = null; });
    p.updatedAt = Date.now();
    save();
  }

  /* ---------- Data contoh ---------- */

  function mondayOfToday(weekOffset) {
    const t = U.today();
    const mon = U.mondayOf(t);
    return U.addDays(mon, weekOffset * 7);
  }

  function buildSampleProjects() {
    const now = Date.now();

    // Proyek 1: tepat waktu. Mulai dua minggu lalu, pekerjaan sedang berjalan.
    const startA = mondayOfToday(-2);
    const actsA = [
      { id: 'a1', name: 'Studi kelayakan & analisis kebutuhan', duration: 5, milestone: false, progress: 100, assigneeId: 'ma2', predecessors: [] },
      { id: 'a2', name: 'Penyusunan spesifikasi teknis & HPS', duration: 6, milestone: false, progress: 100, assigneeId: 'ma1', predecessors: ['a1'] },
      { id: 'a3', name: 'Persetujuan dokumen pengadaan', duration: 2, milestone: false, progress: 100, assigneeId: 'ma1', predecessors: ['a2'] },
      { id: 'a4', name: 'Pengumuman & pendaftaran penyedia', duration: 5, milestone: false, progress: 80, assigneeId: 'ma1', predecessors: ['a3'] },
      { id: 'a5', name: 'Evaluasi penawaran', duration: 6, milestone: false, progress: 40, assigneeId: 'ma2', predecessors: ['a4'] },
      { id: 'a6', name: 'Negosiasi & penetapan pemenang', duration: 3, milestone: false, progress: 0, assigneeId: 'ma1', predecessors: ['a5'] },
      { id: 'a7', name: 'Penandatanganan kontrak', duration: 0, milestone: true, progress: 0, assigneeId: 'ma1', predecessors: ['a6'] },
      { id: 'a8', name: 'Pengembangan aplikasi', duration: 20, milestone: false, progress: 0, assigneeId: 'ma4', predecessors: ['a7'] },
      { id: 'a9', name: 'Pengadaan perangkat keras & jaringan', duration: 10, milestone: false, progress: 0, assigneeId: 'ma4', predecessors: ['a7'] },
      { id: 'a10', name: 'Uji coba pengguna (UAT)', duration: 5, milestone: false, progress: 0, assigneeId: 'ma2', predecessors: ['a8', 'a9'] },
      { id: 'a11', name: 'Pelatihan pengguna', duration: 3, milestone: false, progress: 0, assigneeId: 'ma3', predecessors: ['a10'] },
      { id: 'a12', name: 'Go-live & serah terima', duration: 0, milestone: true, progress: 0, assigneeId: 'ma1', predecessors: ['a11'] }
    ];
    const schedA = S.computeSchedule(actsA, U.toISO(startA), null);
    const deadlineA = U.toISO(U.addDays(schedA.projectEndDate, 5));

    // Proyek 2: terlambat. Mulai enam minggu lalu, deadline lebih awal dari perkiraan selesai.
    const startB = mondayOfToday(-6);
    const actsB = [
      { id: 'b1', name: 'Kajian kebutuhan sistem keuangan', duration: 4, milestone: false, progress: 100, assigneeId: 'mb3', predecessors: [] },
      { id: 'b2', name: 'Penyusunan RAB & spesifikasi teknis', duration: 5, milestone: false, progress: 100, assigneeId: 'mb1', predecessors: ['b1'] },
      { id: 'b3', name: 'Pengumuman pengadaan', duration: 4, milestone: false, progress: 100, assigneeId: 'mb1', predecessors: ['b2'] },
      { id: 'b4', name: 'Evaluasi penawaran & sanggah', duration: 5, milestone: false, progress: 70, assigneeId: 'mb2', predecessors: ['b3'] },
      { id: 'b5', name: 'Penetapan pemenang & kontrak', duration: 0, milestone: true, progress: 0, assigneeId: 'mb1', predecessors: ['b4'] },
      { id: 'b6', name: 'Implementasi modul keuangan', duration: 15, milestone: false, progress: 75, assigneeId: 'mb4', predecessors: ['b5'] },
      { id: 'b7', name: 'Integrasi data & migrasi', duration: 8, milestone: false, progress: 0, assigneeId: 'mb4', predecessors: ['b6'] },
      { id: 'b8', name: 'Uji keamanan & audit sistem', duration: 4, milestone: false, progress: 0, assigneeId: 'mb2', predecessors: ['b7'] },
      { id: 'b9', name: 'Pelatihan & pendampingan pengguna', duration: 4, milestone: false, progress: 0, assigneeId: 'mb3', predecessors: ['b8'] },
      { id: 'b10', name: 'Serah terima & go-live', duration: 0, milestone: true, progress: 0, assigneeId: 'mb1', predecessors: ['b9'] }
    ];
    const schedB = S.computeSchedule(actsB, U.toISO(startB), null);
    const deadlineB = U.toISO(U.addDays(schedB.projectEndDate, -5));

    return [
      {
        id: U.uid(),
        name: 'Pengadaan Sistem Informasi Akademik',
        description: 'Pengadaan dan implementasi sistem informasi akademik terpadu untuk layanan akademik kampus.',
        startDate: U.toISO(startA),
        deadline: deadlineA,
        createdAt: now,
        updatedAt: now,
        members: [
          { id: 'ma1', name: 'Andi Pratama', role: 'Pejabat Pengadaan' },
          { id: 'ma2', name: 'Siti Rahma', role: 'Ketua Tim Teknis' },
          { id: 'ma3', name: 'Budi Santoso', role: 'Analis Sistem' },
          { id: 'ma4', name: 'Rina Wijaya', role: 'Manajer Proyek Penyedia' }
        ],
        activities: actsA
      },
      {
        id: U.uid(),
        name: 'Pengadaan Sistem Informasi Keuangan',
        description: 'Pengadaan sistem informasi keuangan dan integrasinya dengan sistem yang sudah berjalan.',
        startDate: U.toISO(startB),
        deadline: deadlineB,
        createdAt: now - 1,
        updatedAt: now - 1,
        members: [
          { id: 'mb1', name: 'Dewi Lestari', role: 'Pejabat Pengadaan' },
          { id: 'mb2', name: 'Agus Salim', role: 'Ketua Tim Teknis' },
          { id: 'mb3', name: 'Maya Putri', role: 'Analis Sistem' },
          { id: 'mb4', name: 'Joko Susilo', role: 'Manajer Proyek Penyedia' }
        ],
        activities: actsB
      }
    ];
  }

  /** Tambahkan proyek contoh dan simpan. Mengembalikan daftar proyek yang ditambahkan. */
  function loadSample() {
    const samples = buildSampleProjects().map(normalizeProject);
    samples.forEach(function (p) { projects.push(p); });
    save();
    return samples;
  }

  PP.store = {
    KEY: KEY,
    load: load,
    save: save,
    isStorageOk: isStorageOk,
    listProjects: listProjects,
    getProject: getProject,
    createProject: createProject,
    updateProject: updateProject,
    deleteProject: deleteProject,
    addActivity: addActivity,
    updateActivity: updateActivity,
    deleteActivity: deleteActivity,
    addMember: addMember,
    updateMember: updateMember,
    deleteMember: deleteMember,
    loadSample: loadSample,
    // untuk pengujian
    _resetForTests: function () { projects = []; storageOk = true; },
    _setProjectsForTests: function (list) { projects = list.map(normalizeProject); }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PP;
})(typeof window !== 'undefined' ? window : globalThis);

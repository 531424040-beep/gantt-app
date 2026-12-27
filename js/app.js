/* Aplikasi utama: router hash, halaman Beranda, Detail proyek (6 tab), dan modal formulir. */
(function (global) {
  'use strict';
  const PP = global.PP;
  const U = PP.utils, S = PP.schedule, Store = PP.store, Gantt = PP.gantt;
  const esc = U.escapeHtml;

  const app = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  const TABS = [
    { id: 'ringkasan', label: 'Ringkasan' },
    { id: 'aktivitas', label: 'Aktivitas' },
    { id: 'anggota', label: 'Anggota' },
    { id: 'gantt', label: 'Gantt Chart' },
    { id: 'jaringan', label: 'Diagram Jaringan' },
    { id: 'kritis', label: 'Jalur Kritis' }
  ];
  const HOME_TITLE = 'Penjadwal Proyek Pengadaan Sistem Informasi';

  /* ---------------- Router ---------------- */

  function parseRoute() {
    let raw = (global.location.hash || '').replace(/^#\/?/, '');
    let parts;
    try {
      parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
    } catch (e) {
      parts = raw.split('/').filter(Boolean);
    }
    if (parts[0] === 'proyek' && parts[1]) {
      const tab = TABS.some(function (t) { return t.id === parts[2]; }) ? parts[2] : 'ringkasan';
      return { view: 'project', id: parts[1], tab: tab };
    }
    return { view: 'home' };
  }

  function go(hash) {
    if (global.location.hash === hash) render();
    else global.location.hash = hash;
  }

  /* ---------------- Helper UI ---------------- */

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  function statusBadge(onTime) {
    return onTime
      ? '<span class="badge badge-ok">Tepat waktu</span>'
      : '<span class="badge badge-late">Terlambat</span>';
  }

  function emptyBox(iconSvg, title, text, actionsHtml) {
    return '<div class="empty">' +
      '<div class="empty-icon" aria-hidden="true">' + iconSvg + '</div>' +
      '<h2 class="empty-title">' + esc(title) + '</h2>' +
      '<p>' + text + '</p>' +
      (actionsHtml ? '<div class="empty-actions">' + actionsHtml + '</div>' : '') +
      '</div>';
  }

  const ICON_CAL = '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h3M8 17h6"/></svg>';
  const ICON_USERS = '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.1.7 3.5 2.5 3.5 5.2"/></svg>';

  /* ---------------- Beranda ---------------- */

  function renderHome() {
    const projects = Store.listProjects();
    document.title = HOME_TITLE;

    const cards = projects.map(function (p) {
      const sched = S.computeSchedule(p.activities, p.startDate, p.deadline);
      const milestones = p.activities.filter(function (a) { return a.milestone; }).length;
      const href = '#/proyek/' + encodeURIComponent(p.id);
      return '<article class="card project-card">' +
        '<div class="card-head">' +
          '<h3><a href="' + href + '">' + esc(p.name) + '</a></h3>' + statusBadge(sched.onTime) +
        '</div>' +
        '<p class="card-desc">' + (p.description ? esc(p.description) : '<span class="muted">Tanpa deskripsi.</span>') + '</p>' +
        '<div class="progress" aria-label="Progres ' + sched.progress + '%"><div class="progress-fill" style="width:' + sched.progress + '%"></div></div>' +
        '<div class="card-meta"><span><strong>' + sched.progress + '%</strong> selesai</span><span>' + p.activities.length + ' aktivitas · ' + milestones + ' milestone</span><span>' + p.members.length + ' anggota</span></div>' +
        '<dl class="card-dates">' +
          '<div><dt>Mulai</dt><dd>' + U.fmtDate(p.startDate) + '</dd></div>' +
          '<div><dt>Deadline</dt><dd>' + U.fmtDate(p.deadline) + '</dd></div>' +
          '<div><dt>Perkiraan selesai</dt><dd>' + U.fmtDate(sched.projectEndDate) + '</dd></div>' +
        '</dl>' +
        '<div class="card-actions">' +
          '<a class="btn btn-primary btn-sm" href="' + href + '">Buka Proyek</a>' +
          '<button type="button" class="btn btn-ghost btn-sm btn-danger-text" data-action="delete-project" data-id="' + esc(p.id) + '">Hapus</button>' +
        '</div>' +
      '</article>';
    }).join('');

    app.innerHTML =
      '<section class="hero">' +
        '<div class="hero-text">' +
          '<h1>Daftar Proyek</h1>' +
          '<p class="muted">Atur jadwal pengadaan sistem informasi: aktivitas, Gantt chart, diagram jaringan, dan jalur kritis.</p>' +
        '</div>' +
        '<div class="hero-actions">' +
          '<button type="button" class="btn btn-primary" data-action="new-project">+ Buat Proyek</button>' +
          '<button type="button" class="btn btn-outline" data-action="load-sample">Muat Data Contoh</button>' +
        '</div>' +
      '</section>' +
      (projects.length
        ? '<div class="cards">' + cards + '</div>'
        : emptyBox(ICON_CAL, 'Belum ada proyek',
            'Buat proyek pengadaan pertama Anda, atau muat data contoh untuk mencoba semua fitur.',
            '<button type="button" class="btn btn-primary" data-action="new-project">+ Buat Proyek</button>' +
            '<button type="button" class="btn btn-outline" data-action="load-sample">Muat Data Contoh</button>'));
  }

  function renderNotFound() {
    document.title = 'Proyek tidak ditemukan · Penjadwal Proyek';
    app.innerHTML = '<a class="back-link" href="#/">← Kembali ke Daftar Proyek</a>' +
      emptyBox(ICON_CAL, 'Proyek tidak ditemukan', 'Proyek ini mungkin sudah dihapus atau tautannya tidak valid.',
        '<a class="btn btn-primary" href="#/">Kembali ke Beranda</a>');
  }

  /* ---------------- Detail proyek ---------------- */

  function renderProject(project, tab) {
    const sched = S.computeSchedule(project.activities, project.startDate, project.deadline);
    const base = '#/proyek/' + encodeURIComponent(project.id);
    const tabsHtml = TABS.map(function (t) {
      return '<a class="tab' + (t.id === tab ? ' active' : '') + '" href="' + base + '/' + t.id + '"' +
        (t.id === tab ? ' aria-current="page"' : '') + '>' + t.label + '</a>';
    }).join('');

    let content = '';
    switch (tab) {
      case 'aktivitas': content = renderAktivitas(project, sched); break;
      case 'anggota': content = renderAnggota(project, sched); break;
      case 'gantt': content = renderGanttTab(project, sched); break;
      case 'jaringan': content = renderJaringanTab(project, sched); break;
      case 'kritis': content = renderKritisTab(project, sched); break;
      default: content = renderRingkasan(project, sched);
    }

    app.innerHTML =
      '<a class="back-link" href="#/">← Kembali ke Daftar Proyek</a>' +
      '<section class="detail-head">' +
        '<div class="detail-title-row">' +
          '<div class="detail-title">' +
            '<h1>' + esc(project.name) + '</h1>' +
            '<p class="muted">' + (project.description ? esc(project.description) : 'Tanpa deskripsi.') + '</p>' +
          '</div>' +
          '<div class="detail-side">' + statusBadge(sched.onTime) + '</div>' +
        '</div>' +
        '<nav class="tabs" aria-label="Tab proyek">' + tabsHtml + '</nav>' +
      '</section>' +
      '<section class="tab-content" id="tab-content" data-tab="' + tab + '">' + content + '</section>';
    document.title = project.name + ' · Penjadwal Proyek';
  }

  function deadlineText(sched) {
    if (!sched.deadlineDate) return 'Tanpa deadline.';
    if (sched.onTime) {
      const early = U.diffDays(sched.projectEndDate, sched.deadlineDate);
      return early > 0 ? 'Selesai ' + early + ' hari kalender lebih cepat dari deadline.' : 'Selesai tepat pada deadline.';
    }
    return 'Terlambat ' + U.diffDays(sched.deadlineDate, sched.projectEndDate) + ' hari kalender (' + sched.lateWorkdays + ' hari kerja) dari deadline.';
  }

  function criticalChainHtml(project, sched) {
    const byId = new Map();
    project.activities.forEach(function (a) { byId.set(a.id, a); });
    const ids = sched.sortedIds.filter(function (id) { return sched.items[id].critical; });
    if (!ids.length) return '<p class="muted">Belum ada aktivitas.</p>';
    return '<div class="chain">' + ids.map(function (id, i) {
      return (i ? '<span class="chain-arrow" aria-hidden="true">→</span>' : '') +
        '<span class="chain-chip">' + esc(byId.get(id).name) + '</span>';
    }).join('') + '</div>';
  }

  function renderRingkasan(project, sched) {
    const total = project.activities.length;
    const milestones = project.activities.filter(function (a) { return a.milestone; }).length;
    const stats =
      '<div class="stat-grid">' +
        '<div class="stat"><div class="stat-label">Progres</div><div class="stat-value">' + sched.progress + '%</div><div class="progress progress-sm stat-progress"><div class="progress-fill" style="width:' + sched.progress + '%"></div></div></div>' +
        '<div class="stat"><div class="stat-label">Aktivitas</div><div class="stat-value">' + total + '</div><div class="stat-sub">' + milestones + ' milestone</div></div>' +
        '<div class="stat"><div class="stat-label">Anggota</div><div class="stat-value">' + project.members.length + '</div><div class="stat-sub">sumber daya proyek</div></div>' +
        '<div class="stat"><div class="stat-label">Durasi proyek</div><div class="stat-value">' + sched.totalWorkdays + '</div><div class="stat-sub">hari kerja</div></div>' +
        '<div class="stat"><div class="stat-label">Tanggal mulai</div><div class="stat-value sm">' + U.fmtDate(sched.projectStartDate) + '</div><div class="stat-sub">hari kerja pertama</div></div>' +
        '<div class="stat"><div class="stat-label">Deadline</div><div class="stat-value sm">' + U.fmtDate(project.deadline) + '</div><div class="stat-sub">batas waktu</div></div>' +
        '<div class="stat"><div class="stat-label">Perkiraan selesai</div><div class="stat-value sm">' + U.fmtDate(sched.projectEndDate) + '</div><div class="stat-sub">menurut jadwal saat ini</div></div>' +
        '<div class="stat"><div class="stat-label">Status</div><div class="stat-value sm">' + statusBadge(sched.onTime) + '</div><div class="stat-sub">' + esc(deadlineText(sched)) + '</div></div>' +
      '</div>';

    let extra = '';
    if (!total) {
      extra += '<div class="panel callout">' +
        '<h2>Mulai Menyusun Jadwal</h2>' +
        '<p class="muted">Proyek ini belum memiliki aktivitas. Tambahkan anggota tim, lalu susun aktivitas dan ketergantungannya.</p>' +
        '<div class="panel-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="new-activity">+ Tambah Aktivitas</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="new-member">+ Tambah Anggota</button>' +
        '</div>' +
      '</div>';
    }

    extra += '<div class="panel">' +
        '<h2>Jalur Kritis</h2>' +
        '<p class="hint">Aktivitas dengan slack 0. Keterlambatan pada salah satu aktivitas ini akan menggeser tanggal selesai proyek.</p>' +
        criticalChainHtml(project, sched) +
        (total ? '<p class="panel-note">' + sched.criticalIds.length + ' dari ' + total + ' aktivitas berada di jalur kritis. Lihat rincian ES, EF, LS, LF, dan slack di tab <a href="#/proyek/' + encodeURIComponent(project.id) + '/kritis">Jalur Kritis</a>.</p>' : '') +
      '</div>' +
      '<div class="panel">' +
        '<h2>Info Proyek</h2>' +
        '<p>' + (project.description ? esc(project.description) : '<span class="muted">Belum ada deskripsi proyek.</span>') + '</p>' +
        '<div class="panel-actions">' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="edit-project">Ubah Info Proyek</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-action="delete-project" data-id="' + esc(project.id) + '">Hapus Proyek</button>' +
        '</div>' +
      '</div>';

    return stats + extra;
  }

  function renderAktivitas(project, sched) {
    const members = new Map();
    project.members.forEach(function (m) { members.set(m.id, m); });
    const acts = new Map();
    project.activities.forEach(function (a) { acts.set(a.id, a); });

    const head = '<div class="section-head">' +
      '<div><h2>Daftar Aktivitas</h2><p class="hint">Durasi dihitung dalam hari kerja (Senin–Jumat). Tanggal mulai dan selesai dihitung otomatis oleh CPM dari aktivitas pendahulu.</p></div>' +
      '<button type="button" class="btn btn-primary" data-action="new-activity">+ Tambah Aktivitas</button>' +
    '</div>';

    if (!project.activities.length) {
      return head + emptyBox(ICON_CAL, 'Belum ada aktivitas',
        'Tambahkan aktivitas pertama, misalnya "Studi kelayakan" atau "Pengumuman pengadaan".',
        '<button type="button" class="btn btn-primary" data-action="new-activity">+ Tambah Aktivitas</button>');
    }

    const rows = project.activities.map(function (a) {
      const it = sched.items[a.id];
      const predNames = (a.predecessors || []).filter(function (p) { return acts.has(p); }).map(function (p) { return acts.get(p).name; });
      const predTitle = predNames.join(', ');
      const member = a.assigneeId ? members.get(a.assigneeId) : null;
      return '<tr data-activity-row="' + esc(a.id) + '">' +
        '<td class="col-name">' + esc(a.name) + (a.milestone ? ' <span class="badge badge-blue">Milestone</span>' : '') + '</td>' +
        '<td class="nowrap">' + (a.milestone ? '<span class="muted">0 hari</span>' : it.duration + ' hari') + '</td>' +
        '<td class="nowrap">' + U.fmtDate(it.startDate) + '</td>' +
        '<td class="nowrap">' + U.fmtDate(it.endDate) + '</td>' +
        '<td>' + (predNames.length ? '<span class="pred-text" title="' + esc(predTitle) + '">' + esc(predTitle) + '</span>' : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (member ? esc(member.name) + (member.role ? '<div class="sub">' + esc(member.role) + '</div>' : '') : '<span class="muted">—</span>') + '</td>' +
        '<td><div class="prog-cell"><div class="progress progress-sm"><div class="progress-fill" style="width:' + it.progress + '%"></div></div><span>' + it.progress + '%</span></div></td>' +
        '<td class="nowrap"><div class="row-actions">' +
          '<button type="button" class="btn btn-outline btn-xs" data-action="edit-activity" data-id="' + esc(a.id) + '">Ubah</button>' +
          '<button type="button" class="btn btn-danger btn-xs" data-action="delete-activity" data-id="' + esc(a.id) + '">Hapus</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    return head +
      '<div class="table-wrap"><table class="table">' +
        '<thead><tr>' +
          '<th>Aktivitas</th><th>Durasi</th><th>Mulai</th><th>Selesai</th><th>Pendahulu</th><th>Penanggung Jawab</th><th>Progres</th><th>Aksi</th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<p class="hint table-foot">' + project.activities.length + ' aktivitas · ' +
        project.activities.filter(function (a) { return a.milestone; }).length + ' milestone. Tanda “Milestone” berarti aktivitas tidak memiliki durasi.</p>';
  }

  function renderAnggota(project, sched) {
    const head = '<div class="section-head">' +
      '<div><h2>Anggota & Sumber Daya</h2><p class="hint">Anggota adalah sumber daya proyek. Tetapkan penanggung jawab setiap aktivitas di tab Aktivitas.</p></div>' +
      '<button type="button" class="btn btn-primary" data-action="new-member">+ Tambah Anggota</button>' +
    '</div>';

    if (!project.members.length) {
      return head + emptyBox(ICON_USERS, 'Belum ada anggota',
        'Tambahkan anggota tim atau penyedia, lalu pilih mereka sebagai penanggung jawab aktivitas.',
        '<button type="button" class="btn btn-primary" data-action="new-member">+ Tambah Anggota</button>');
    }

    const cards = project.members.map(function (m) {
      const assigned = project.activities.filter(function (a) { return a.assigneeId === m.id; });
      const tasksHtml = assigned.length
        ? '<ul class="mini-list">' + assigned.map(function (a) {
            return '<li><span>' + esc(a.name) + (a.milestone ? ' <span class="badge badge-blue">Milestone</span>' : '') + '</span><span class="mini-pct">' + sched.items[a.id].progress + '%</span></li>';
          }).join('') + '</ul>'
        : '<p class="muted">Belum menjadi penanggung jawab aktivitas.</p>';
      return '<article class="card member-card">' +
        '<div class="card-head">' +
          '<div class="member-id"><h3>' + esc(m.name) + '</h3><p class="muted member-role">' + (m.role ? esc(m.role) : 'Tanpa peran') + '</p></div>' +
          '<div class="row-actions">' +
            '<button type="button" class="btn btn-outline btn-xs" data-action="edit-member" data-id="' + esc(m.id) + '">Ubah</button>' +
            '<button type="button" class="btn btn-danger btn-xs" data-action="delete-member" data-id="' + esc(m.id) + '">Hapus</button>' +
          '</div>' +
        '</div>' +
        '<div class="member-tasks">' +
          '<div class="member-tasks-title">Penanggung jawab ' + assigned.length + ' aktivitas</div>' + tasksHtml +
        '</div>' +
      '</article>';
    }).join('');

    return head + '<div class="cards cards-2">' + cards + '</div>';
  }

  function legendHtml() {
    return '<div class="legend">' +
      '<span class="lg"><i class="lg-swatch lg-bar"></i>Aktivitas</span>' +
      '<span class="lg"><i class="lg-swatch lg-prog"></i>Progres</span>' +
      '<span class="lg"><i class="lg-swatch lg-crit"></i>Kritis</span>' +
      '<span class="lg"><i class="lg-swatch lg-ms"></i>Milestone</span>' +
      '<span class="lg"><i class="lg-swatch lg-wk"></i>Akhir pekan (libur)</span>' +
      '<span class="lg"><i class="lg-swatch lg-today"></i>Hari ini</span>' +
      '<span class="lg"><i class="lg-swatch lg-dead"></i>Deadline</span>' +
      '<span class="lg"><i class="lg-swatch lg-dep"></i>Ketergantungan</span>' +
    '</div>';
  }

  function renderGanttTab(project, sched) {
    return '<div class="section-head">' +
        '<div><h2>Gantt Chart</h2><p class="hint">Setiap batang menunjukkan rentang tanggal aktivitas. Geser ke samping untuk melihat seluruh jadwal.</p></div>' +
      '</div>' +
      legendHtml() +
      Gantt.renderGantt(project, sched);
  }

  function renderJaringanTab(project, sched) {
    return '<div class="section-head">' +
        '<div><h2>Diagram Jaringan</h2><p class="hint">Kotak biru tua adalah aktivitas kritis. Panah menunjukkan ketergantungan dari aktivitas pendahulu ke aktivitas berikutnya. Geser ke samping bila diagram lebar.</p></div>' +
      '</div>' +
      '<div class="legend">' +
        '<span class="lg"><i class="lg-swatch lg-crit"></i>Aktivitas kritis</span>' +
        '<span class="lg"><i class="lg-swatch lg-net"></i>Aktivitas tidak kritis</span>' +
        '<span class="lg"><i class="lg-swatch lg-dep"></i>Ketergantungan</span>' +
      '</div>' +
      Gantt.renderNetwork(project, sched);
  }

  function renderKritisTab(project, sched) {
    const head = '<div class="section-head">' +
      '<div><h2>Jalur Kritis (Critical Path Method)</h2><p class="hint">Perhitungan maju menghasilkan ES dan EF. Perhitungan mundur menghasilkan LS dan LF. Slack = LS − ES.</p></div>' +
    '</div>';

    if (!project.activities.length) {
      return head + emptyBox(ICON_CAL, 'Belum ada aktivitas',
        'Tambahkan aktivitas untuk menghitung jalur kritis proyek.',
        '<button type="button" class="btn btn-primary" data-action="new-activity">+ Tambah Aktivitas</button>');
    }

    const list = project.activities.map(function (a) { return { a: a, it: sched.items[a.id] }; });
    list.sort(function (x, y) { return x.it.es - y.it.es || x.it.ef - y.it.ef; });

    const stats = '<div class="stat-grid stat-grid-5">' +
      '<div class="stat"><div class="stat-label">Durasi total</div><div class="stat-value">' + sched.totalWorkdays + '</div><div class="stat-sub">hari kerja</div></div>' +
      '<div class="stat"><div class="stat-label">Perkiraan selesai</div><div class="stat-value sm">' + U.fmtDate(sched.projectEndDate) + '</div><div class="stat-sub">' + U.fmtDate(sched.projectEndDate, 'full') + '</div></div>' +
      '<div class="stat"><div class="stat-label">Deadline</div><div class="stat-value sm">' + U.fmtDate(project.deadline) + '</div><div class="stat-sub">' + U.fmtDate(project.deadline, 'full') + '</div></div>' +
      '<div class="stat"><div class="stat-label">Aktivitas kritis</div><div class="stat-value">' + sched.criticalIds.length + '</div><div class="stat-sub">dari ' + project.activities.length + ' aktivitas</div></div>' +
      '<div class="stat"><div class="stat-label">Status</div><div class="stat-value sm">' + statusBadge(sched.onTime) + '</div><div class="stat-sub">' + esc(deadlineText(sched)) + '</div></div>' +
    '</div>';

    const rows = list.map(function (entry) {
      const a = entry.a, it = entry.it;
      return '<tr class="' + (it.critical ? 'row-crit' : '') + '">' +
        '<td class="col-name">' + esc(a.name) + (a.milestone ? ' <span class="badge badge-blue">Milestone</span>' : '') + '</td>' +
        '<td class="nowrap">' + (it.milestone ? '<span class="muted">0</span>' : it.duration) + '</td>' +
        '<td class="nowrap">' + U.fmtDate(it.startDate) + '</td>' +
        '<td class="nowrap">' + U.fmtDate(it.endDate) + '</td>' +
        '<td class="nowrap">' + U.fmtDate(it.lsDate) + '</td>' +
        '<td class="nowrap">' + U.fmtDate(it.lfDate) + '</td>' +
        '<td class="nowrap">' + (it.critical ? '<strong>0</strong>' : it.slack + ' hari') + '</td>' +
        '<td class="nowrap">' + (it.critical ? '<span class="badge badge-crit">Kritis</span>' : '<span class="badge badge-gray">Longgar</span>') + '</td>' +
      '</tr>';
    }).join('');

    return head + stats +
      '<div class="panel">' +
        '<h2>Rangkaian Aktivitas Kritis</h2>' +
        '<p class="hint">Urutan aktivitas dengan slack 0, diurutkan berdasarkan tanggal mulai paling awal.</p>' +
        criticalChainHtml(project, sched) +
      '</div>' +
      '<div class="info-box"><strong>Cara membaca:</strong> ES = tanggal mulai paling awal, EF = tanggal selesai paling awal, LS = tanggal mulai paling lambat, LF = tanggal selesai paling lambat, Slack = kelonggaran waktu dalam hari kerja. Aktivitas dengan slack 0 disebut kritis dan tidak boleh terlambat.</div>' +
      '<div class="table-wrap"><table class="table">' +
        '<thead><tr><th>Aktivitas</th><th>Durasi</th><th>ES</th><th>EF</th><th>LS</th><th>LF</th><th>Slack</th><th>Status</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>';
  }

  /* ---------------- Modal ---------------- */

  function closeModal() {
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function openModal(opts) {
    modalRoot.innerHTML =
      '<div class="modal-overlay">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
          '<div class="modal-head">' +
            '<h2 id="modal-title">' + esc(opts.title) + '</h2>' +
            '<button type="button" class="icon-btn" data-close aria-label="Tutup">✕</button>' +
          '</div>' +
          '<form class="modal-body" id="modal-form" novalidate>' +
            '<div class="form-error" id="form-error" role="alert" hidden></div>' +
            opts.body +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-outline" data-close>Batal</button>' +
              '<button type="submit" class="btn btn-primary">' + esc(opts.submitLabel || 'Simpan') + '</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';
    document.body.classList.add('modal-open');

    const overlay = modalRoot.querySelector('.modal-overlay');
    const form = modalRoot.querySelector('#modal-form');
    const errBox = modalRoot.querySelector('#form-error');

    modalRoot.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', closeModal);
    });
    overlay.addEventListener('mousedown', function (e) {
      if (e.target === overlay) closeModal();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      errBox.hidden = true;
      try {
        const result = opts.onSubmit(new FormData(form), form);
        if (result !== false) closeModal();
      } catch (err) {
        errBox.textContent = err && err.message ? err.message : 'Terjadi kesalahan. Silakan coba lagi.';
        errBox.hidden = false;
        errBox.scrollIntoView({ block: 'nearest' });
      }
    });
    if (opts.onMount) opts.onMount(form);
    const first = form.querySelector('input:not([type="checkbox"]):not([type="hidden"]), select, textarea');
    if (first) first.focus();
    return form;
  }

  /* ---------------- Modal proyek ---------------- */

  function openProjectModal(project) {
    const isEdit = !!project;
    const defStart = U.toISO(U.today());
    const defDeadline = U.toISO(U.addDays(U.today(), 45));
    openModal({
      title: isEdit ? 'Ubah Info Proyek' : 'Buat Proyek Baru',
      submitLabel: isEdit ? 'Simpan Perubahan' : 'Buat Proyek',
      body:
        '<label class="field">Nama Proyek' +
          '<input type="text" name="name" maxlength="120" required placeholder="Contoh: Pengadaan Sistem Informasi Akademik" value="' + esc(isEdit ? project.name : '') + '">' +
        '</label>' +
        '<label class="field">Deskripsi <span class="opt">(opsional)</span>' +
          '<textarea name="description" rows="3" maxlength="500" placeholder="Tujuan dan ruang lingkup proyek">' + esc(isEdit ? project.description : '') + '</textarea>' +
        '</label>' +
        '<div class="form-row">' +
          '<label class="field">Tanggal Mulai' +
            '<input type="date" name="startDate" required value="' + esc(isEdit ? project.startDate : defStart) + '">' +
          '</label>' +
          '<label class="field">Deadline' +
            '<input type="date" name="deadline" required value="' + esc(isEdit ? project.deadline : defDeadline) + '">' +
          '</label>' +
        '</div>' +
        '<p class="hint">Tanggal mulai menjadi acuan perhitungan jadwal. Akhir pekan (Sabtu–Minggu) dihitung sebagai hari libur.</p>',
      onSubmit: function (fd, form) {
        const data = {
          name: fd.get('name'),
          description: fd.get('description'),
          startDate: form.elements.startDate.value,
          deadline: form.elements.deadline.value
        };
        if (isEdit) {
          Store.updateProject(project.id, data);
          toast('Info proyek diperbarui.');
          render();
        } else {
          const p = Store.createProject(data);
          toast('Proyek berhasil dibuat.');
          go('#/proyek/' + encodeURIComponent(p.id) + '/ringkasan');
        }
      }
    });
  }

  /* ---------------- Modal aktivitas ---------------- */

  function predOptionsHtml(project, activity, selected) {
    const others = project.activities.filter(function (a) { return !activity || a.id !== activity.id; });
    if (!others.length) {
      return '<p class="hint">Belum ada aktivitas lain. Tambahkan aktivitas lain terlebih dahulu untuk membuat ketergantungan.</p>';
    }
    return others.map(function (a) {
      const cycle = activity ? S.createsCycle(project.activities, activity.id, [a.id]) : null;
      const checked = selected.indexOf(a.id) !== -1 && !cycle;
      return '<label class="check-line pred-item' + (cycle ? ' disabled' : '') + '">' +
        '<input type="checkbox" name="predecessors" value="' + esc(a.id) + '"' + (checked ? ' checked' : '') + (cycle ? ' disabled' : '') + '>' +
        '<span>' + esc(a.name) + (a.milestone ? ' <span class="badge badge-blue">Milestone</span>' : '') +
        (cycle ? ' <em class="cycle-note">(melingkar, tidak dapat dipilih)</em>' : '') + '</span>' +
      '</label>';
    }).join('');
  }

  function openActivityModal(project, activity) {
    const isEdit = !!activity;
    const selected = isEdit ? (activity.predecessors || []).slice() : [];
    const currentAssignee = isEdit ? (activity.assigneeId || '') : '';
    const memberOpts = '<option value="">— Belum ditentukan —</option>' + project.members.map(function (m) {
      return '<option value="' + esc(m.id) + '"' + (m.id === currentAssignee ? ' selected' : '') + '>' +
        esc(m.name) + (m.role ? ' — ' + esc(m.role) : '') + '</option>';
    }).join('');
    const durationVal = isEdit ? (activity.milestone ? 0 : activity.duration) : 5;
    const progressVal = isEdit ? activity.progress : 0;

    openModal({
      title: isEdit ? 'Ubah Aktivitas' : 'Tambah Aktivitas',
      submitLabel: isEdit ? 'Simpan Perubahan' : 'Tambah Aktivitas',
      body:
        '<label class="field">Nama Aktivitas' +
          '<input type="text" name="name" maxlength="120" required placeholder="Contoh: Evaluasi penawaran" value="' + esc(isEdit ? activity.name : '') + '">' +
        '</label>' +
        '<div class="check-line milestone-line">' +
          '<input type="checkbox" name="milestone" id="act-milestone"' + (isEdit && activity.milestone ? ' checked' : '') + '>' +
          '<label for="act-milestone">Milestone (kejadian penting, tanpa durasi)</label>' +
        '</div>' +
        '<div class="form-row">' +
          '<label class="field">Durasi (hari kerja)' +
            '<input type="number" name="duration" id="act-duration" min="1" max="365" step="1" value="' + durationVal + '">' +
          '</label>' +
          '<label class="field">Progres (%)' +
            '<input type="number" name="progress" min="0" max="100" step="1" value="' + progressVal + '">' +
          '</label>' +
        '</div>' +
        '<label class="field">Penanggung Jawab' +
          '<select name="assignee">' + memberOpts + '</select>' +
        '</label>' +
        '<fieldset class="field pred-field">' +
          '<legend>Aktivitas Pendahulu</legend>' +
          '<p class="hint">Aktivitas ini dimulai setelah semua pendahulu selesai. Pilihan yang akan membentuk ketergantungan melingkar dinonaktifkan.</p>' +
          '<div class="pred-list">' + predOptionsHtml(project, activity, selected) + '</div>' +
        '</fieldset>',
      onMount: function (form) {
        const ms = form.elements.milestone;
        const dur = form.elements.duration;
        if (ms.checked) dur.dataset.prev = '1';
        function sync() {
          if (ms.checked) {
            if (Number(dur.value) > 0) dur.dataset.prev = dur.value;
            dur.value = 0;
            dur.disabled = true;
          } else {
            dur.disabled = false;
            if (!Number(dur.value)) dur.value = dur.dataset.prev || '1';
          }
        }
        ms.addEventListener('change', sync);
        if (ms.checked) sync();
      },
      onSubmit: function (fd, form) {
        const milestone = form.elements.milestone.checked;
        const data = {
          name: fd.get('name'),
          milestone: milestone,
          duration: milestone ? 0 : form.elements.duration.value,
          progress: fd.get('progress'),
          assigneeId: fd.get('assignee') || null,
          predecessors: fd.getAll('predecessors')
        };
        if (isEdit) {
          Store.updateActivity(project.id, activity.id, data);
          toast('Aktivitas diperbarui.');
        } else {
          Store.addActivity(project.id, data);
          toast('Aktivitas ditambahkan.');
        }
        render();
      }
    });
  }

  /* ---------------- Modal anggota ---------------- */

  function openMemberModal(project, member) {
    const isEdit = !!member;
    openModal({
      title: isEdit ? 'Ubah Anggota' : 'Tambah Anggota',
      submitLabel: isEdit ? 'Simpan Perubahan' : 'Tambah Anggota',
      body:
        '<label class="field">Nama' +
          '<input type="text" name="name" maxlength="80" required placeholder="Contoh: Siti Rahma" value="' + esc(isEdit ? member.name : '') + '">' +
        '</label>' +
        '<label class="field">Peran / Jabatan <span class="opt">(opsional)</span>' +
          '<input type="text" name="role" maxlength="80" placeholder="Contoh: Ketua Tim Teknis" value="' + esc(isEdit ? member.role : '') + '">' +
        '</label>',
      onSubmit: function (fd) {
        const data = { name: fd.get('name'), role: fd.get('role') };
        if (isEdit) {
          Store.updateMember(project.id, member.id, data);
          toast('Anggota diperbarui.');
        } else {
          Store.addMember(project.id, data);
          toast('Anggota ditambahkan.');
        }
        render();
      }
    });
  }

  /* ---------------- Aksi ---------------- */

  function loadSampleProjects() {
    const existing = Store.listProjects().length;
    if (existing && !global.confirm('Tambahkan 2 proyek contoh ke daftar proyek?')) return;
    const added = Store.loadSample();
    toast(added.length + ' proyek contoh ditambahkan.');
    render();
  }

  function handleAction(action, el) {
    const route = parseRoute();
    const project = route.view === 'project' ? Store.getProject(route.id) : null;
    const id = el.dataset.id;

    switch (action) {
      case 'new-project':
        openProjectModal(null);
        break;
      case 'load-sample':
        loadSampleProjects();
        break;
      case 'edit-project':
        if (project) openProjectModal(project);
        break;
      case 'delete-project': {
        const pid = id || (project && project.id);
        const p = pid ? Store.getProject(pid) : null;
        if (!p) break;
        if (!global.confirm('Hapus proyek "' + p.name + '" beserta seluruh aktivitas dan anggotanya?')) break;
        Store.deleteProject(pid);
        toast('Proyek dihapus.');
        if (route.view === 'project') go('#/');
        else render();
        break;
      }
      case 'new-activity':
        if (project) openActivityModal(project, null);
        break;
      case 'edit-activity':
        if (project) {
          const a = project.activities.find(function (x) { return x.id === id; });
          if (a) openActivityModal(project, a);
        }
        break;
      case 'delete-activity':
        if (project) {
          const a = project.activities.find(function (x) { return x.id === id; });
          if (!a) break;
          if (!global.confirm('Hapus aktivitas "' + a.name + '"? Aktivitas ini juga akan dilepas dari daftar pendahulu aktivitas lain.')) break;
          Store.deleteActivity(project.id, id);
          toast('Aktivitas dihapus.');
          render();
        }
        break;
      case 'new-member':
        if (project) openMemberModal(project, null);
        break;
      case 'edit-member':
        if (project) {
          const m = project.members.find(function (x) { return x.id === id; });
          if (m) openMemberModal(project, m);
        }
        break;
      case 'delete-member':
        if (project) {
          const m = project.members.find(function (x) { return x.id === id; });
          if (!m) break;
          if (!global.confirm('Hapus anggota "' + m.name + '"? Aktivitas yang ditugaskan kepadanya akan menjadi tanpa penanggung jawab.')) break;
          Store.deleteMember(project.id, id);
          toast('Anggota dihapus.');
          render();
        }
        break;
      default:
        break;
    }
  }

  /* ---------------- Render & inisialisasi ---------------- */

  function render() {
    const route = parseRoute();
    if (route.view === 'project') {
      const project = Store.getProject(route.id);
      if (!project) { renderNotFound(); return; }
      renderProject(project, route.tab);
    } else {
      renderHome();
    }
  }

  function init() {
    Store.load();
    global.addEventListener('hashchange', function () {
      global.scrollTo(0, 0);
      render();
    });
    document.addEventListener('click', function (e) {
      const el = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el || !app.contains(el)) return;
      handleAction(el.dataset.action, el);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalRoot.firstChild) closeModal();
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  PP.app = { parseRoute: parseRoute, render: render, openProjectModal: openProjectModal, openActivityModal: openActivityModal, openMemberModal: openMemberModal };
})(typeof window !== 'undefined' ? window : globalThis);

/* Renderer Gantt Chart (HTML + SVG) dan Diagram Jaringan (SVG). */
(function (global) {
  'use strict';
  const PP = (global.PP = global.PP || {});
  const U = PP.utils;
  const S = PP.schedule;
  const esc = U.escapeHtml;

  const DW = 34;          // lebar satu hari (px)
  const ROW_H = 36;       // tinggi satu baris (px)

  function emptyHtml() {
    return '<div class="empty">' +
      '<div class="empty-icon" aria-hidden="true"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 14h4M7 17h7"/></svg></div>' +
      '<h2 class="empty-title">Belum ada aktivitas</h2>' +
      '<p>Tambahkan aktivitas di tab <strong>Aktivitas</strong> terlebih dahulu. Grafik akan muncul otomatis.</p>' +
      '</div>';
  }

  /* ---------------- Gantt Chart ---------------- */

  function renderGantt(project, sched) {
    const byId = new Map();
    project.activities.forEach(function (a) { byId.set(a.id, a); });
    const rows = [];
    sched.sortedIds.forEach(function (id) {
      if (byId.has(id)) rows.push({ act: byId.get(id), it: sched.items[id] });
    });
    if (!rows.length) return emptyHtml();

    const today = U.today();
    // Timeline selalu mulai hari Senin agar pola akhir pekan sejajar.
    const tStart = U.mondayOf(sched.projectStartDate);
    const baseEnd = sched.projectEndDate.getTime() > today.getTime() ? sched.projectEndDate : today;
    let tEnd = U.addDays(U.sundayOf(baseEnd), 7);
    if (sched.deadlineDate && sched.deadlineDate.getTime() > tEnd.getTime() && U.diffDays(tStart, sched.deadlineDate) <= 520) {
      tEnd = U.addDays(U.sundayOf(sched.deadlineDate), 7);
    }
    let totalDays = U.diffDays(tStart, tEnd) + 1;
    if (totalDays > 600) { totalDays = 600; tEnd = U.addDays(tStart, 599); }
    const totalW = totalDays * DW;

    function offset(date) { return U.diffDays(tStart, date); }

    // Header bulan
    let monthsHtml = '';
    let i = 0;
    while (i < totalDays) {
      const d = U.addDays(tStart, i);
      const keyM = d.getUTCFullYear() * 12 + d.getUTCMonth();
      let j = i;
      while (j < totalDays) {
        const dj = U.addDays(tStart, j);
        if (dj.getUTCFullYear() * 12 + dj.getUTCMonth() !== keyM) break;
        j++;
      }
      monthsHtml += '<div class="g-month" style="width:' + ((j - i) * DW) + 'px">' +
        U.BULAN[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + '</div>';
      i = j;
    }

    // Header hari
    let daysHtml = '';
    for (let k = 0; k < totalDays; k++) {
      const d = U.addDays(tStart, k);
      const we = !U.isWorkday(d);
      daysHtml += '<div class="g-day' + (we ? ' weekend' : '') + '" style="width:' + DW + 'px">' +
        '<span>' + U.HARI_SINGKAT[d.getUTCDay()] + '</span><b>' + d.getUTCDate() + '</b></div>';
    }

    // Baris label + bar
    const rowIndex = new Map();
    let labelsHtml = '';
    let rowsHtml = '';
    rows.forEach(function (r, idx) {
      rowIndex.set(r.act.id, idx);
      const it = r.it;
      const assignee = r.act.assigneeId ? project.members.find(function (m) { return m.id === r.act.assigneeId; }) : null;
      const meta = (it.milestone ? 'Milestone' : it.duration + ' hari') + ' · ' + U.fmtDate(it.startDate);
      labelsHtml += '<div class="g-label-row' + (it.critical ? ' critical' : '') + '" title="' + esc(r.act.name) + '">' +
        '<span class="g-dot' + (it.critical ? ' crit' : '') + '"></span>' +
        '<div class="g-label-text"><span class="g-label-name">' + esc(r.act.name) + '</span>' +
        '<span class="g-label-meta">' + esc(meta) + (assignee ? ' · ' + esc(assignee.name) : '') + '</span></div></div>';

      const tip = r.act.name + ' — ' + U.fmtDate(it.startDate, 'long') + ' s.d. ' + U.fmtDate(it.endDate, 'long') +
        (it.milestone ? ' (milestone)' : ' · ' + it.duration + ' hari kerja') + ' · Progres ' + it.progress + '%';

      let barHtml = '';
      if (it.milestone) {
        const x = offset(it.startDate) * DW;
        barHtml = '<div class="g-milestone' + (it.critical ? ' critical' : '') + '" style="left:' + (x - 7) + 'px" title="' + esc(tip) + '"></div>';
      } else {
        const x = offset(it.startDate) * DW;
        const w = Math.max(DW, (offset(it.endDate) - offset(it.startDate) + 1) * DW);
        barHtml = '<div class="g-bar' + (it.critical ? ' critical' : '') + '" style="left:' + x + 'px;width:' + w + 'px" title="' + esc(tip) + '">' +
          '<div class="g-prog" style="width:' + it.progress + '%"></div></div>';
      }
      rowsHtml += '<div class="g-row" style="height:' + ROW_H + 'px">' + barHtml + '</div>';
    });

    const bodyH = rows.length * ROW_H;
    const critSet = new Set(sched.criticalIds);
    function cy(idx) { return idx * ROW_H + ROW_H / 2; }

    // Garis ketergantungan
    let edges = '';
    rows.forEach(function (r, idx) {
      const seen = new Set();
      (r.act.predecessors || []).forEach(function (pid) {
        if (seen.has(pid) || !rowIndex.has(pid)) return;
        seen.add(pid);
        const pi = rowIndex.get(pid);
        const p = rows[pi];
        const xEnd = p.it.milestone ? offset(p.it.startDate) * DW : (offset(p.it.endDate) + 1) * DW;
        const xStart = offset(r.it.startDate) * DW;
        const y1 = cy(pi), y2 = cy(idx);
        const isCrit = critSet.has(pid) && critSet.has(r.act.id) && p.it.ef === r.it.es;
        const stroke = isCrit ? '#1d4ed8' : '#64748b';
        const marker = isCrit ? 'g-arr-c' : 'g-arr';
        const x1 = xEnd + 2, x2 = xStart - 4;
        let d;
        if (x2 >= x1 + 14) {
          d = 'M ' + x1 + ' ' + y1 + ' H ' + (x1 + 8) + ' V ' + y2 + ' H ' + x2;
        } else {
          const dir = y2 > y1 ? 1 : (y2 < y1 ? -1 : 1);
          const ym = y1 + dir * (ROW_H / 2);
          const bx = Math.max(x1 + 8, xStart - 14);
          d = 'M ' + x1 + ' ' + y1 + ' H ' + (x1 + 8) + ' V ' + ym + ' H ' + bx + ' V ' + y2 + ' H ' + x2;
        }
        edges += '<path d="' + d + '" class="g-edge" stroke="' + stroke + '" marker-end="url(#' + marker + ')"/>';
      });
    });

    // Garis hari ini dan deadline
    let markers = '';
    const todayOff = offset(today);
    const deadlineOff = sched.deadlineDate ? offset(sched.deadlineDate) : null;
    let todayLabelTop = 4;
    if (deadlineOff !== null && deadlineOff >= 0 && deadlineOff < totalDays) {
      const dx = (deadlineOff + 0.5) * DW;
      const lx = Math.min(Math.max(dx - 25, 2), totalW - 56);
      markers += '<line x1="' + dx + '" y1="0" x2="' + dx + '" y2="' + bodyH + '" class="g-deadline"/>' +
        '<rect x="' + lx + '" y="4" width="54" height="17" rx="4" fill="#dc2626"/>' +
        '<text x="' + (lx + 27) + '" y="16" text-anchor="middle" class="g-tag-text">Deadline</text>';
      if (Math.abs(todayOff - deadlineOff) * DW < 64) todayLabelTop = 24;
    }
    if (todayOff >= 0 && todayOff < totalDays) {
      const tx = (todayOff + 0.5) * DW;
      const lx = Math.min(Math.max(tx - 23, 2), totalW - 50);
      markers += '<line x1="' + tx + '" y1="0" x2="' + tx + '" y2="' + bodyH + '" class="g-today"/>' +
        '<rect x="' + lx + '" y="' + todayLabelTop + '" width="46" height="17" rx="4" fill="#0284c7"/>' +
        '<text x="' + (lx + 23) + '" y="' + (todayLabelTop + 12) + '" text-anchor="middle" class="g-tag-text">Hari ini</text>';
    }

    const wkStyle = 'background-image:repeating-linear-gradient(to right,transparent 0,transparent ' + (5 * DW) + 'px,#eaf0f8 ' + (5 * DW) + 'px,#eaf0f8 ' + (7 * DW) + 'px);background-size:' + (7 * DW) + 'px 100%;';

    const svg = '<svg class="g-svg" width="' + totalW + '" height="' + bodyH + '" viewBox="0 0 ' + totalW + ' ' + bodyH + '" aria-hidden="true">' +
      '<defs>' +
      '<marker id="g-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#64748b"/></marker>' +
      '<marker id="g-arr-c" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#1d4ed8"/></marker>' +
      '</defs>' +
      edges + markers + '</svg>';

    return '<div class="gantt" role="img" aria-label="Gantt chart proyek ' + esc(project.name) + '">' +
      '<div class="gantt-labels">' +
        '<div class="g-head-label">Aktivitas</div>' + labelsHtml +
      '</div>' +
      '<div class="gantt-scroll">' +
        '<div class="gantt-canvas" style="width:' + totalW + 'px">' +
          '<div class="g-months">' + monthsHtml + '</div>' +
          '<div class="g-days" style="' + wkStyle + '">' + daysHtml + '</div>' +
          '<div class="gantt-body" style="height:' + bodyH + 'px;' + wkStyle + '">' + rowsHtml + svg + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ---------------- Diagram Jaringan ---------------- */

  function wrapText(text, maxChars, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const candidate = cur ? cur + ' ' + w : w;
      if (candidate.length <= maxChars || !cur) {
        cur = candidate;
      } else {
        lines.push(cur);
        cur = w;
        if (lines.length === maxLines - 1) break;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) lines.length = maxLines;
    const used = lines.join(' ');
    if (used.length < String(text || '').length) {
      let last = lines[lines.length - 1] || '';
      if (last.length > maxChars - 1) last = last.slice(0, maxChars - 1);
      lines[lines.length - 1] = last.replace(/\s+$/, '') + '…';
    }
    return lines.slice(0, maxLines);
  }

  function renderNetwork(project, sched) {
    const acts = project.activities;
    if (!acts.length) return emptyHtml();

    const NW = 178, NH = 80, GX = 58, GY = 18, PAD = 18;
    const byId = new Map();
    acts.forEach(function (a) { byId.set(a.id, a); });
    const layers = S.buildLayers(acts);
    const layerOf = new Map();
    layers.forEach(function (layer, li) { layer.forEach(function (id) { layerOf.set(id, li); }); });

    // Urutkan node dalam satu layer berdasarkan ES lalu nama.
    const pos = new Map();
    let maxRows = 0;
    layers.forEach(function (layer) {
      layer.sort(function (x, y) {
        const ix = sched.items[x], iy = sched.items[y];
        return ix.es - iy.es || String(byId.get(x).name).localeCompare(String(byId.get(y).name), 'id');
      });
      if (layer.length > maxRows) maxRows = layer.length;
    });
    const maxColH = maxRows * NH + Math.max(0, maxRows - 1) * GY;
    layers.forEach(function (layer, li) {
      const colH = layer.length * NH + (layer.length - 1) * GY;
      const y0 = PAD + (maxColH - colH) / 2;
      layer.forEach(function (id, idx) {
        pos.set(id, { x: PAD + li * (NW + GX), y: y0 + idx * (NH + GY) });
      });
    });

    const width = PAD * 2 + layers.length * NW + Math.max(0, layers.length - 1) * GX;
    const height = PAD * 2 + maxColH;

    // Panah (edge) digambar lebih dulu agar berada di belakang kotak.
    let edges = '';
    acts.forEach(function (a) {
      const s = pos.get(a.id);
      if (!s) return;
      const seen = new Set();
      (a.predecessors || []).forEach(function (pid) {
        if (seen.has(pid)) return;
        const p = pos.get(pid);
        if (!p) return;
        seen.add(pid);
        const itP = sched.items[pid], itS = sched.items[a.id];
        const isCrit = itP && itS && itP.critical && itS.critical && itP.ef === itS.es;
        const x1 = p.x + NW, y1 = p.y + NH / 2;
        const x2 = s.x - 3, y2 = s.y + NH / 2;
        const dx = Math.max(26, (x2 - x1) / 2);
        const d = 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + dx) + ' ' + y1 + ', ' + (x2 - dx) + ' ' + y2 + ', ' + x2 + ' ' + y2;
        edges += '<path d="' + d + '" class="net-edge" stroke="' + (isCrit ? '#1d4ed8' : '#94a3b8') + '" marker-end="url(#' + (isCrit ? 'net-arr-c' : 'net-arr') + ')"/>';
      });
    });

    let nodes = '';
    acts.forEach(function (a) {
      const p = pos.get(a.id);
      if (!p) return;
      const it = sched.items[a.id];
      const lines = wrapText(a.name, 23, 2);
      const meta = (it.milestone ? 'Milestone' : it.duration + ' hari') + ' · ' + U.fmtDate(it.startDate);
      const tip = a.name + (it.critical ? ' (kritis)' : '') + ' — ' + U.fmtDate(it.startDate, 'long') + ' s.d. ' + U.fmtDate(it.endDate, 'long');
      const cx = p.x + NW / 2;
      let textHtml = '';
      if (lines.length === 1) {
        textHtml += '<text x="' + cx + '" y="' + (p.y + 30) + '" text-anchor="middle" class="net-name">' + esc(lines[0]) + '</text>';
        textHtml += '<text x="' + cx + '" y="' + (p.y + 54) + '" text-anchor="middle" class="net-meta' + (it.critical ? ' on' : '') + '">' + esc(meta) + '</text>';
      } else {
        textHtml += '<text x="' + cx + '" y="' + (p.y + 22) + '" text-anchor="middle" class="net-name">' + esc(lines[0]) + '</text>';
        textHtml += '<text x="' + cx + '" y="' + (p.y + 38) + '" text-anchor="middle" class="net-name">' + esc(lines[1]) + '</text>';
        textHtml += '<text x="' + cx + '" y="' + (p.y + 62) + '" text-anchor="middle" class="net-meta' + (it.critical ? ' on' : '') + '">' + esc(meta) + '</text>';
      }
      nodes += '<g class="net-node">' +
        '<title>' + esc(tip) + '</title>' +
        '<rect x="' + p.x + '" y="' + p.y + '" width="' + NW + '" height="' + NH + '" rx="11" class="net-box' + (it.critical ? ' critical' : '') + (it.milestone ? ' milestone' : '') + '"/>' +
        textHtml + '</g>';
    });

    return '<div class="net-wrap" role="img" aria-label="Diagram jaringan proyek ' + esc(project.name) + '">' +
      '<svg class="net-svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' +
      '<defs>' +
      '<marker id="net-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#94a3b8"/></marker>' +
      '<marker id="net-arr-c" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#1d4ed8"/></marker>' +
      '</defs>' + edges + nodes + '</svg></div>';
  }

  PP.gantt = { renderGantt: renderGantt, renderNetwork: renderNetwork };

  if (typeof module !== 'undefined' && module.exports) module.exports = PP;
})(typeof window !== 'undefined' ? window : globalThis);

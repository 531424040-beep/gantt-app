/* Mesin penjadwalan: kalender hari kerja (Senin-Jumat), CPM (ES/EF/LS/LF/slack), deteksi siklus. */
(function (global) {
  'use strict';
  const PP = (global.PP = global.PP || {});
  const U = PP.utils;
  const MS_DAY = U.MS_DAY;

  /** Geser tanggal ke hari kerja pertama pada/setelah tanggal tersebut. */
  function normalizeStart(d) {
    let x = new Date(d.getTime());
    while (!U.isWorkday(x)) x = U.addDays(x, 1);
    return x;
  }

  /**
   * Tanggal hari kerja ke-index (0 = hari kerja pertama pada/setelah startDate).
   * index 0 -> startDate (jika hari kerja), index 1 -> hari kerja berikutnya, dst.
   */
  function workdayToDate(startDate, index) {
    let d = normalizeStart(startDate);
    let rem = Math.max(0, Math.floor(index || 0));
    let guard = 0;
    while (rem > 0 && guard < 20000) {
      d = U.addDays(d, 1);
      if (U.isWorkday(d)) rem--;
      guard++;
    }
    return d;
  }

  /** Jumlah hari kerja pada rentang (fromDate, toDate]. */
  function workdaysBetween(fromDate, toDate) {
    if (!fromDate || !toDate || toDate.getTime() <= fromDate.getTime()) return 0;
    let n = 0, d = new Date(fromDate.getTime()), guard = 0;
    while (d.getTime() < toDate.getTime() && guard < 5000) {
      d = U.addDays(d, 1);
      if (U.isWorkday(d)) n++;
      guard++;
    }
    return n;
  }

  /** Daftar pendahulu unik yang valid (ada di daftar dan bukan diri sendiri). */
  function validPreds(activity, map) {
    const seen = new Set();
    const out = [];
    (activity.predecessors || []).forEach(function (p) {
      if (p && p !== activity.id && map.has(p) && !seen.has(p)) { seen.add(p); out.push(p); }
    });
    return out;
  }

  /** Urutan topologis (Kahn). complete=false berarti ada siklus. */
  function topoOrder(activities) {
    const map = new Map();
    activities.forEach(function (a) { map.set(a.id, a); });
    const indeg = new Map(), succ = new Map();
    activities.forEach(function (a) { indeg.set(a.id, 0); succ.set(a.id, []); });
    activities.forEach(function (a) {
      validPreds(a, map).forEach(function (p) {
        indeg.set(a.id, indeg.get(a.id) + 1);
        succ.get(p).push(a.id);
      });
    });
    const queue = [];
    activities.forEach(function (a) { if (indeg.get(a.id) === 0) queue.push(a.id); });
    const order = [];
    let head = 0;
    while (head < queue.length) {
      const id = queue[head++];
      order.push(id);
      succ.get(id).forEach(function (sid) {
        const v = indeg.get(sid) - 1;
        indeg.set(sid, v);
        if (v === 0) queue.push(sid);
      });
    }
    return { order: order, complete: order.length === activities.length, succ: succ, map: map };
  }

  /**
   * Cek apakah menambahkan predecessor `predIds` ke `activityId` membuat ketergantungan melingkar.
   * Mengembalikan id pendahulu yang bermasalah, atau null jika aman.
   * Jika activityId baru (null), selalu aman.
   */
  function createsCycle(activities, activityId, predIds) {
    if (!activityId) return null;
    const list = Array.isArray(predIds) ? predIds : [];
    const map = new Map();
    activities.forEach(function (a) { map.set(a.id, a); });
    const succ = new Map();
    activities.forEach(function (a) { succ.set(a.id, []); });
    activities.forEach(function (a) {
      validPreds(a, map).forEach(function (p) { succ.get(p).push(a.id); });
    });
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      if (p === activityId) return p;
      if (!map.has(p)) continue;
      // Apakah ada jalur dari activityId ke p? Jika ya, edge p -> activityId membentuk siklus.
      const seen = new Set([activityId]);
      const stack = [activityId];
      while (stack.length) {
        const cur = stack.pop();
        const nexts = succ.get(cur) || [];
        for (let i = 0; i < nexts.length; i++) {
          const s = nexts[i];
          if (s === p) return p;
          if (!seen.has(s)) { seen.add(s); stack.push(s); }
        }
      }
    }
    return null;
  }

  /**
   * Hitung jadwal CPM lengkap.
   * Aturan: finish-to-start, tanpa lag. Durasi dalam hari kerja. Milestone berdurasi 0.
   * Return: { startDate, projectStartDate, projectEndDate, totalWorkdays, items, sortedIds,
   *           criticalIds, progress, deadlineDate, onTime, lateWorkdays }
   */
  function computeSchedule(activities, startISO, deadlineISO) {
    const acts = Array.isArray(activities) ? activities : [];
    const rawStart = U.parseISO(startISO) || U.today();
    const start = normalizeStart(rawStart);
    const topo = topoOrder(acts);
    const map = topo.map;
    const fullOrder = topo.order.slice();
    acts.forEach(function (a) { if (fullOrder.indexOf(a.id) === -1) fullOrder.push(a.id); });
    const indexOf = new Map();
    fullOrder.forEach(function (id, i) { indexOf.set(id, i); });

    function durOf(a) {
      if (!a) return 0;
      if (a.milestone) return 0;
      return Math.max(1, Math.round(Number(a.duration) || 1));
    }

    // Daftar suksesor eksplisit (dibangun dari pendahulu valid).
    const succMap = new Map();
    acts.forEach(function (a) { succMap.set(a.id, []); });
    acts.forEach(function (a) {
      validPreds(a, map).forEach(function (p) { succMap.get(p).push(a.id); });
    });

    const ES = new Map(), EF = new Map(), LS = new Map(), LF = new Map();

    // Forward pass: earliest start / earliest finish.
    fullOrder.forEach(function (id) {
      const a = map.get(id);
      let es = 0;
      validPreds(a, map).forEach(function (p) {
        if (EF.has(p)) es = Math.max(es, EF.get(p));
      });
      ES.set(id, es);
      EF.set(id, es + durOf(a));
    });

    const projectEndIndex = acts.length ? Math.max.apply(null, fullOrder.map(function (id) { return EF.get(id); })) : 0;

    // Backward pass: latest finish / latest start.
    const rev = fullOrder.slice().reverse();
    rev.forEach(function (id) {
      const a = map.get(id);
      const ss = succMap.get(id) || [];
      let lf = projectEndIndex;
      if (ss.length) {
        lf = Infinity;
        ss.forEach(function (s) { if (LS.has(s)) lf = Math.min(lf, LS.get(s)); });
        if (!Number.isFinite(lf)) lf = projectEndIndex;
      }
      LF.set(id, lf);
      LS.set(id, lf - durOf(a));
    });

    const items = {};
    acts.forEach(function (a) {
      const d = durOf(a);
      const es = ES.get(a.id), ef = EF.get(a.id);
      const ls = LS.get(a.id), lf = LF.get(a.id);
      const slack = Math.max(0, ls - es);
      const startDate = workdayToDate(start, es);
      const endDate = d > 0 ? workdayToDate(start, ef - 1) : workdayToDate(start, es);
      const lsDate = workdayToDate(start, ls);
      const lfDate = d > 0 ? workdayToDate(start, lf - 1) : workdayToDate(start, lf);
      items[a.id] = {
        id: a.id,
        duration: d,
        es: es,
        ef: ef,
        ls: ls,
        lf: lf,
        slack: slack,
        critical: slack === 0,
        startDate: startDate,
        endDate: endDate,
        lsDate: lsDate,
        lfDate: lfDate,
        milestone: !!a.milestone,
        progress: Math.round(U.clamp(a.progress, 0, 100))
      };
    });

    const sortedIds = acts.map(function (a) { return a.id; }).sort(function (x, y) {
      const ix = items[x], iy = items[y];
      return ix.es - iy.es || ix.ef - iy.ef || indexOf.get(x) - indexOf.get(y);
    });

    const criticalIds = sortedIds.filter(function (id) { return items[id].critical; });

    const projectStartDate = workdayToDate(start, 0);
    let projectEndDate = projectStartDate;
    acts.forEach(function (a) {
      const e = items[a.id].endDate;
      if (e.getTime() > projectEndDate.getTime()) projectEndDate = e;
    });

    // Progres proyek: rata-rata tertimbang durasi (milestone berbobot 1).
    let num = 0, den = 0;
    acts.forEach(function (a) {
      const w = a.milestone ? 1 : Math.max(1, items[a.id].duration);
      num += items[a.id].progress * w;
      den += w;
    });
    const progress = den ? Math.round(num / den) : 0;

    const deadlineDate = U.parseISO(deadlineISO);
    const onTime = deadlineDate ? projectEndDate.getTime() <= deadlineDate.getTime() : true;
    const lateWorkdays = deadlineDate && !onTime ? workdaysBetween(deadlineDate, projectEndDate) : 0;

    return {
      startDate: start,
      projectStartDate: projectStartDate,
      projectEndDate: projectEndDate,
      totalWorkdays: projectEndIndex,
      items: items,
      sortedIds: sortedIds,
      criticalIds: criticalIds,
      progress: progress,
      deadlineDate: deadlineDate,
      onTime: onTime,
      lateWorkdays: lateWorkdays
    };
  }

  /**
   * Bagi aktivitas ke lapisan (layer) untuk diagram jaringan.
   * Layer = panjang jalur terpanjang dari aktivitas tanpa pendahulu.
   */
  function buildLayers(activities) {
    const topo = topoOrder(activities);
    const map = topo.map;
    const full = topo.order.slice();
    activities.forEach(function (a) { if (full.indexOf(a.id) === -1) full.push(a.id); });
    const level = new Map();
    full.forEach(function (id) {
      const a = map.get(id);
      let lv = 0;
      validPreds(a, map).forEach(function (p) {
        if (level.has(p)) lv = Math.max(lv, level.get(p) + 1);
      });
      level.set(id, lv);
    });
    const layers = [];
    full.forEach(function (id) {
      const lv = level.get(id) || 0;
      if (!layers[lv]) layers[lv] = [];
      layers[lv].push(id);
    });
    const out = [];
    layers.forEach(function (l) { if (l && l.length) out.push(l); });
    return out;
  }

  PP.schedule = {
    normalizeStart: normalizeStart,
    workdayToDate: workdayToDate,
    workdaysBetween: workdaysBetween,
    topoOrder: topoOrder,
    createsCycle: createsCycle,
    computeSchedule: computeSchedule,
    buildLayers: buildLayers
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PP;
})(typeof window !== 'undefined' ? window : globalThis);

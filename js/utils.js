/* Utilitas umum: tanggal (UTC, tanpa jam), format Indonesia, dan helper kecil. */
(function (global) {
  'use strict';
  const PP = (global.PP = global.PP || {});

  const MS_DAY = 86400000;
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function makeDate(y, m, d) { return new Date(Date.UTC(y, m, d)); }

  /** Tanggal hari ini (tanggal lokal) dalam representasi UTC tengah malam. */
  function today() {
    const n = new Date();
    return makeDate(n.getFullYear(), n.getMonth(), n.getDate());
  }

  /** 'YYYY-MM-DD' -> Date UTC, atau null jika tidak valid. */
  function parseISO(s) {
    if (typeof s !== 'string') return null;
    const p = s.split('-');
    if (p.length !== 3) return null;
    const y = Number(p[0]), m = Number(p[1]) - 1, d = Number(p[2]);
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
    const dt = makeDate(y, m, d);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function toISO(d) {
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  function toDate(v) {
    if (v instanceof Date) return v;
    if (typeof v === 'string') return parseISO(v);
    return null;
  }

  function addDays(d, n) { return new Date(d.getTime() + n * MS_DAY); }
  function diffDays(a, b) { return Math.round((b.getTime() - a.getTime()) / MS_DAY); }
  function isWorkday(d) { const w = d.getUTCDay(); return w !== 0 && w !== 6; }
  function mondayOf(d) { return addDays(d, -((d.getUTCDay() + 6) % 7)); }
  function sundayOf(d) { return addDays(mondayOf(d), 6); }

  /**
   * Format tanggal Indonesia.
   * style: 'short' (4 Jan 2027), 'long' (4 Januari 2027), 'full' (Sen, 4 Jan 2027).
   */
  function fmtDate(v, style) {
    const d = toDate(v);
    if (!d) return '—';
    const wd = d.getUTCDay(), day = d.getUTCDate(), mon = d.getUTCMonth(), yr = d.getUTCFullYear();
    if (style === 'long') return day + ' ' + BULAN[mon] + ' ' + yr;
    if (style === 'full') return HARI_SINGKAT[wd] + ', ' + day + ' ' + BULAN_SINGKAT[mon] + ' ' + yr;
    return day + ' ' + BULAN_SINGKAT[mon] + ' ' + yr;
  }

  function clamp(n, min, max) {
    n = Number(n);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function uid() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; });
  }

  PP.utils = {
    MS_DAY: MS_DAY,
    BULAN: BULAN,
    BULAN_SINGKAT: BULAN_SINGKAT,
    HARI: HARI,
    HARI_SINGKAT: HARI_SINGKAT,
    pad: pad,
    makeDate: makeDate,
    today: today,
    parseISO: parseISO,
    toISO: toISO,
    toDate: toDate,
    addDays: addDays,
    diffDays: diffDays,
    isWorkday: isWorkday,
    mondayOf: mondayOf,
    sundayOf: sundayOf,
    fmtDate: fmtDate,
    clamp: clamp,
    uid: uid,
    escapeHtml: escapeHtml
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PP;
})(typeof window !== 'undefined' ? window : globalThis);

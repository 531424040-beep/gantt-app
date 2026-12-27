/* Uji E2E (Chrome headless via puppeteer-core): menguji alur nyata semua fitur di browser.
   Jalankan: npm run test:e2e  (opsional: setel CHROME_PATH) */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { createServer } = require('../server.js');

const SHOTS = path.join(__dirname, 'screenshots');
let stepNo = 0;
function log(msg) { stepNo++; console.log('  [' + String(stepNo).padStart(2, '0') + '] ' + msg); }

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  for (const c of candidates) if (c && fs.existsSync(c)) return c;
  throw new Error('Chrome/Edge tidak ditemukan. Setel variabel lingkungan CHROME_PATH.');
}

function listen(server) {
  return new Promise(function (resolve) { server.listen(0, '127.0.0.1', function () { resolve(server.address().port); }); });
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = createServer();
  const port = await listen(server);
  const base = 'http://127.0.0.1:' + port + '/';
  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });

  const errors = [];
  const dialogs = [];
  page.on('pageerror', function (e) { errors.push('pageerror: ' + e.message); });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', async function (d) { dialogs.push(d.message()); try { await d.accept(); } catch (e) { /* diabaikan */ } });

  /* ---------- Helper ---------- */
  const text = (sel) => page.$eval(sel, (el) => el.innerText.replace(/\s+/g, ' ').trim());
  const texts = (sel) => page.$$eval(sel, (els) => els.map((el) => el.innerText.replace(/\s+/g, ' ').trim()));
  const count = (sel) => page.$$eval(sel, (els) => els.length);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitCount(sel, n) {
    await page.waitForFunction((s, n) => document.querySelectorAll(s).length === n, { timeout: 6000 }, sel, n);
  }
  async function waitText(sel, sub) {
    await page.waitForFunction((s, t) => { const el = document.querySelector(s); return !!el && el.innerText.includes(t); }, { timeout: 6000 }, sel, sub);
  }
  async function waitModalClosed() {
    await page.waitForFunction(() => !document.querySelector('#modal-form'), { timeout: 6000 });
  }
  async function clickAction(action) {
    await page.evaluate((a) => {
      const els = Array.from(document.querySelectorAll('[data-action="' + a + '"]'));
      const el = els.find((e) => e.offsetParent !== null) || els[0];
      if (!el) throw new Error('Tombol aksi tidak ditemukan: ' + a);
      el.click();
    }, action);
  }
  async function openProjectCard(name) {
    const ok = await page.evaluate((name) => {
      const card = Array.from(document.querySelectorAll('.project-card')).find((c) => c.querySelector('h3').textContent.trim() === name);
      if (!card) return false;
      card.querySelector('h3 a').click();
      return true;
    }, name);
    assert.ok(ok, 'kartu proyek ditemukan: ' + name);
    await page.waitForFunction((name) => {
      const h = document.querySelector('.detail-title h1');
      return !!h && h.textContent.trim() === name;
    }, { timeout: 6000 }, name);
  }
  async function clickTab(label) {
    const ok = await page.evaluate((label) => {
      const tab = Array.from(document.querySelectorAll('.tab')).find((a) => a.textContent.trim() === label);
      if (!tab) return false;
      tab.click();
      return true;
    }, label);
    assert.ok(ok, 'tab ditemukan: ' + label);
    await page.waitForFunction((label) => {
      const t = document.querySelector('.tab.active');
      return !!t && t.textContent.trim() === label;
    }, { timeout: 6000 }, label);
  }
  async function setInput(name, value) {
    const ok = await page.evaluate((name, value) => {
      const form = document.querySelector('#modal-form');
      if (!form || !form.elements[name]) return false;
      const el = form.elements[name];
      if (el.type === 'checkbox') {
        el.checked = !!value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }, name, value);
    assert.ok(ok, 'input modal: ' + name);
  }
  async function setSelectByText(name, sub) {
    const ok = await page.evaluate((name, sub) => {
      const form = document.querySelector('#modal-form');
      const sel = form && form.elements[name];
      if (!sel) return false;
      const opt = Array.from(sel.options).find((o) => o.textContent.includes(sub));
      if (!opt) return false;
      sel.value = opt.value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }, name, sub);
    assert.ok(ok, 'opsi select ' + name + ' berisi ' + sub);
  }
  async function setPred(labelSub, checked) {
    return page.evaluate((labelSub, checked) => {
      const items = Array.from(document.querySelectorAll('.pred-item'));
      const item = items.find((i) => i.innerText.includes(labelSub));
      if (!item) return 'not-found';
      const cb = item.querySelector('input');
      if (checked && cb.disabled) return 'disabled';
      cb.checked = checked;
      return 'ok';
    }, labelSub, checked);
  }
  async function predState(labelSub) {
    return page.evaluate((labelSub) => {
      const items = Array.from(document.querySelectorAll('.pred-item'));
      const item = items.find((i) => i.innerText.includes(labelSub));
      if (!item) return null;
      const cb = item.querySelector('input');
      return { disabled: cb.disabled, checked: cb.checked, text: item.innerText.replace(/\s+/g, ' ').trim() };
    }, labelSub);
  }
  async function submitModal() { await page.click('#modal-form button[type="submit"]'); }
  async function formError() {
    return page.evaluate(() => { const e = document.querySelector('#form-error'); return e && !e.hidden ? e.textContent.trim() : ''; });
  }
  async function cancelModal() {
    await page.click('.modal-actions [data-close]');
    await waitModalClosed();
  }
  async function clickRowAction(rowName, action) {
    const ok = await page.evaluate((rowName, action) => {
      const row = Array.from(document.querySelectorAll('tr')).find((r) => {
        const td = r.querySelector('td');
        return td && td.textContent.trim().startsWith(rowName);
      });
      if (!row) return false;
      const btn = row.querySelector('[data-action="' + action + '"]');
      if (!btn) return false;
      btn.click();
      return true;
    }, rowName, action);
    assert.ok(ok, 'tombol ' + action + ' pada baris ' + rowName);
    await page.waitForSelector('#modal-form');
  }
  async function clickMemberAction(memberName, action) {
    const ok = await page.evaluate((memberName, action) => {
      const card = Array.from(document.querySelectorAll('.member-card')).find((c) => c.textContent.includes(memberName));
      if (!card) return false;
      const btn = card.querySelector('[data-action="' + action + '"]');
      if (!btn) return false;
      btn.click();
      return true;
    }, memberName, action);
    assert.ok(ok, 'aksi ' + action + ' anggota ' + memberName);
  }
  async function rowCells(rowName) {
    return page.evaluate((rowName) => {
      const row = Array.from(document.querySelectorAll('.table tbody tr')).find((r) => {
        const td = r.querySelector('td');
        return td && td.textContent.trim().startsWith(rowName);
      });
      if (!row) return null;
      return Array.from(row.querySelectorAll('td')).map((td) => td.innerText.replace(/\s+/g, ' ').trim());
    }, rowName);
  }
  async function shot(name, fullPage) {
    await page.screenshot({ path: path.join(SHOTS, name), fullPage: !!fullPage });
  }
  async function pageOverflow() {
    return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  }

  /* ---------- 1. Beranda kosong ---------- */
  log('Buka beranda: keadaan kosong, tombol Buat Proyek dan Muat Data Contoh');
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  assert.equal(await text('h1'), 'Daftar Proyek');
  assert.equal(await count('.project-card'), 0);
  assert.ok((await text('.empty')).includes('Belum ada proyek'));
  assert.ok(await count('[data-action="new-project"]') >= 1);
  assert.ok(await count('[data-action="load-sample"]') >= 1);

  /* ---------- 2. Muat data contoh ---------- */
  log('Muat data contoh: 2 kartu proyek, progres, status Tepat waktu dan Terlambat');
  await clickAction('load-sample');
  await waitCount('.project-card', 2);
  const badges = await texts('.project-card .badge');
  assert.deepEqual(badges, ['Tepat waktu', 'Terlambat']);
  const widths = await page.$$eval('.project-card .progress-fill', (els) => els.map((e) => parseFloat(e.style.width)));
  assert.ok(widths[0] > 0 && widths[0] < 100, 'progres contoh pertama di antara 0 dan 100');
  assert.ok(widths[1] > 0 && widths[1] < 100, 'progres contoh kedua di antara 0 dan 100');
  const homeText = await text('#app');
  assert.ok(homeText.includes('Pengadaan Sistem Informasi Akademik'));
  assert.ok(homeText.includes('Pengadaan Sistem Informasi Keuangan'));
  await shot('desktop-home.png', true);

  /* ---------- 3. Buat proyek + validasi ---------- */
  log('Buat proyek baru: validasi nama kosong, lalu simpan dan buka halaman detail');
  await clickAction('new-project');
  await page.waitForSelector('#modal-form');
  assert.equal(await text('#modal-title'), 'Buat Proyek Baru');
  await submitModal();
  assert.match(await formError(), /Nama proyek wajib diisi/);
  await setInput('name', 'Uji Proyek SI');
  await setInput('description', 'Proyek untuk pengujian otomatis semua fitur.');
  await setInput('startDate', '2027-01-04');
  await setInput('deadline', '2027-03-01');
  await submitModal();
  await waitModalClosed();
  await page.waitForFunction(() => /#\/proyek\/[^/]+\/ringkasan$/.test(location.hash), { timeout: 6000 });
  assert.equal(await text('.detail-title h1'), 'Uji Proyek SI');
  assert.equal(await text('.tab.active'), 'Ringkasan');
  assert.equal(await text('.detail-side .badge'), 'Tepat waktu');
  let statText = await text('.stat-grid');
  assert.ok(statText.includes('Progres 0%'));
  assert.ok(statText.includes('Aktivitas 0'));
  assert.ok((await text('#app')).includes('Mulai Menyusun Jadwal'));
  await shot('desktop-ringkasan-kosong.png', true);

  log('Kembali ke beranda: kartu proyek baru muncul (3 kartu)');
  await page.click('.back-link');
  await waitCount('.project-card', 3);
  const newCard = await page.evaluate(() => {
    const c = Array.from(document.querySelectorAll('.project-card')).find((x) => x.querySelector('h3').textContent.trim() === 'Uji Proyek SI');
    return c ? c.innerText.replace(/\s+/g, ' ').trim() : '';
  });
  assert.ok(newCard.includes('Tepat waktu'));
  assert.ok(newCard.includes('0% selesai'));
  assert.ok(newCard.includes('0 aktivitas'));
  await openProjectCard('Uji Proyek SI');

  /* ---------- 4. Anggota ---------- */
  log('Anggota: tambah, validasi nama kosong, ubah peran');
  await clickTab('Anggota');
  assert.ok((await text('#tab-content')).includes('Belum ada anggota'));
  await clickAction('new-member');
  await page.waitForSelector('#modal-form');
  await submitModal();
  assert.match(await formError(), /Nama anggota wajib diisi/);
  await setInput('name', 'Budi');
  await setInput('role', 'Analis');
  await submitModal();
  await waitModalClosed();
  await waitCount('.member-card', 1);
  await clickAction('new-member');
  await setInput('name', 'Siti');
  await setInput('role', 'Manajer');
  await submitModal();
  await waitModalClosed();
  await waitCount('.member-card', 2);
  await clickMemberAction('Budi', 'edit-member');
  await page.waitForSelector('#modal-form');
  assert.equal(await text('#modal-title'), 'Ubah Anggota');
  await setInput('role', 'Ketua Tim Teknis');
  await submitModal();
  await waitModalClosed();
  await waitText('.member-card', 'Ketua Tim Teknis');
  await shot('desktop-anggota.png', true);

  /* ---------- 5. Aktivitas ---------- */
  log('Aktivitas: validasi durasi, tambah 4 aktivitas + 1 milestone dengan pendahulu dan penanggung jawab');
  await clickTab('Aktivitas');
  assert.ok((await text('#tab-content')).includes('Belum ada aktivitas'));
  await clickAction('new-activity');
  await page.waitForSelector('#modal-form');
  await setInput('name', 'Durasi Salah');
  await setInput('duration', '0');
  await submitModal();
  assert.match(await formError(), /Durasi harus bilangan bulat 1 sampai 365 hari kerja/);
  await setInput('name', 'Persiapan');
  await setInput('duration', '5');
  await setInput('progress', '100');
  await setSelectByText('assignee', 'Budi');
  await submitModal();
  await waitModalClosed();
  await waitCount('tr[data-activity-row]', 1);

  await clickAction('new-activity');
  await setInput('name', 'Pengadaan');
  await setInput('duration', '3');
  await setInput('progress', '0');
  await setSelectByText('assignee', 'Siti');
  assert.equal(await setPred('Persiapan', true), 'ok');
  await submitModal();
  await waitModalClosed();
  await waitCount('tr[data-activity-row]', 2);

  await clickAction('new-activity');
  await setInput('name', 'Implementasi');
  await setInput('duration', '10');
  assert.equal(await setPred('Pengadaan', true), 'ok');
  await submitModal();
  await waitModalClosed();
  await waitCount('tr[data-activity-row]', 3);

  await clickAction('new-activity');
  await setInput('name', 'Pelatihan');
  await setInput('duration', '2');
  await setSelectByText('assignee', 'Siti');
  assert.equal(await setPred('Pengadaan', true), 'ok');
  await submitModal();
  await waitModalClosed();
  await waitCount('tr[data-activity-row]', 4);

  await clickAction('new-activity');
  await page.waitForSelector('#modal-form');
  await setInput('name', 'Serah Terima');
  await setInput('milestone', true);
  assert.equal(await page.$eval('#act-duration', (el) => el.disabled), true, 'durasi nonaktif saat milestone');
  assert.equal(await setPred('Implementasi', true), 'ok');
  assert.equal(await setPred('Pelatihan', true), 'ok');
  await submitModal();
  await waitModalClosed();
  await waitCount('tr[data-activity-row]', 5);

  let cells = await rowCells('Persiapan');
  assert.deepEqual(cells.slice(0, 2), ['Persiapan', '5 hari']);
  assert.equal(cells[2], '4 Jan 2027');
  assert.equal(cells[3], '8 Jan 2027');
  assert.equal(cells[4], '—');
  assert.equal(cells[5], 'Budi Ketua Tim Teknis');
  assert.equal(cells[6], '100%');
  cells = await rowCells('Pengadaan');
  assert.deepEqual(cells.slice(1, 4), ['3 hari', '11 Jan 2027', '13 Jan 2027']);
  assert.equal(cells[4], 'Persiapan');
  assert.equal(cells[5], 'Siti Manajer');
  cells = await rowCells('Implementasi');
  assert.deepEqual(cells.slice(1, 4), ['10 hari', '14 Jan 2027', '27 Jan 2027']);
  assert.equal(cells[4], 'Pengadaan');
  cells = await rowCells('Pelatihan');
  assert.deepEqual(cells.slice(1, 4), ['2 hari', '14 Jan 2027', '15 Jan 2027']);
  cells = await rowCells('Serah Terima');
  assert.ok(cells[0].includes('Milestone'));
  assert.deepEqual(cells.slice(1, 4), ['0 hari', '28 Jan 2027', '28 Jan 2027']);
  assert.equal(cells[4], 'Implementasi, Pelatihan');
  await shot('desktop-aktivitas.png', true);

  /* ---------- 6. Cegah ketergantungan melingkar ---------- */
  log('Cegah ketergantungan melingkar: opsi melingkar dinonaktifkan di formulir dan ditolak store');
  await clickRowAction('Persiapan', 'edit-activity');
  await page.waitForSelector('#modal-form');
  const st1 = await predState('Pengadaan');
  assert.equal(st1.disabled, true);
  assert.ok(st1.text.includes('melingkar'));
  assert.equal((await predState('Implementasi')).disabled, true);
  assert.equal((await predState('Pelatihan')).disabled, true);
  assert.equal((await predState('Serah Terima')).disabled, true);
  assert.equal(await setPred('Pengadaan', true), 'disabled');
  await cancelModal();

  const cycleMsg = await page.evaluate(() => {
    const p = PP.store.listProjects().find((x) => x.name === 'Uji Proyek SI');
    const a = p.activities.find((x) => x.name === 'Persiapan');
    const b = p.activities.find((x) => x.name === 'Pengadaan');
    const c = p.activities.find((x) => x.name === 'Implementasi');
    const before = a.predecessors.slice();
    let msg1 = '', msg2 = '';
    try { PP.store.updateActivity(p.id, a.id, { name: a.name, duration: 5, milestone: false, progress: 100, predecessors: [b.id] }); } catch (e) { msg1 = e.message; }
    try { PP.store.updateActivity(p.id, a.id, { name: a.name, duration: 5, milestone: false, progress: 100, predecessors: [c.id] }); } catch (e) { msg2 = e.message; }
    const after = PP.store.getProject(p.id).activities.find((x) => x.id === a.id).predecessors.slice();
    return { msg1, msg2, unchanged: JSON.stringify(before) === JSON.stringify(after) };
  });
  assert.match(cycleMsg.msg1, /Ketergantungan melingkar/);
  assert.match(cycleMsg.msg2, /Ketergantungan melingkar/);
  assert.equal(cycleMsg.unchanged, true);

  /* ---------- 7. Gantt Chart ---------- */
  log('Gantt Chart: 4 batang, 1 milestone, 5 garis ketergantungan, garis deadline, akhir pekan');
  await clickTab('Gantt Chart');
  await page.waitForSelector('.gantt');
  assert.equal(await count('.g-row'), 5);
  assert.equal(await count('.g-label-row'), 5);
  assert.equal(await count('.g-bar'), 4);
  assert.equal(await count('.g-milestone'), 1);
  assert.equal(await count('.g-edge'), 5);
  assert.ok(await count('.g-day.weekend') > 0);
  assert.equal(await count('.g-deadline'), 1);
  assert.equal(await count('.g-today'), 0);
  const barInfo = await page.$$eval('.g-bar', (els) => els.map((e) => ({ title: e.title, width: e.style.width, left: e.style.left, prog: e.querySelector('.g-prog').style.width, crit: e.classList.contains('critical') })));
  const impBar = barInfo.find((b) => b.title.startsWith('Implementasi'));
  assert.equal(impBar.width, (14 * 34) + 'px', 'batang Implementasi mencakup 14 hari kalender (10 hari kerja + 2 akhir pekan)');
  assert.equal(impBar.prog, '0%');
  const prepBar = barInfo.find((b) => b.title.startsWith('Persiapan'));
  assert.equal(prepBar.prog, '100%');
  assert.equal(prepBar.crit, true);
  const msInfo = await page.$eval('.g-milestone', (e) => ({ title: e.title, left: e.style.left, crit: e.classList.contains('critical') }));
  assert.ok(msInfo.title.includes('Serah Terima'));
  assert.ok(msInfo.crit);
  const gScroll = await page.$eval('.gantt-scroll', (e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
  assert.ok(gScroll.sw > gScroll.cw, 'Gantt dapat digeser ke samping');
  await shot('desktop-gantt.png', true);

  /* ---------- 8. Diagram Jaringan ---------- */
  log('Diagram Jaringan: 5 node, 5 panah, 4 node kritis');
  await clickTab('Diagram Jaringan');
  await page.waitForSelector('.net-svg');
  assert.equal(await count('.net-node'), 5);
  assert.equal(await count('.net-edge'), 5);
  assert.equal(await count('.net-box.critical'), 4);
  const nodeNames = await page.$$eval('.net-node .net-name', (els) => els.map((e) => e.textContent));
  const joined = nodeNames.join(' ');
  ['Persiapan', 'Pengadaan', 'Implementasi', 'Pelatihan', 'Serah'].forEach((n) => assert.ok(joined.includes(n), 'node ' + n));
  await shot('desktop-jaringan.png', true);

  /* ---------- 9. Jalur Kritis ---------- */
  log('Jalur Kritis: ES, EF, LS, LF, slack, status kritis/longgar, dan ringkasan');
  await clickTab('Jalur Kritis');
  await page.waitForSelector('.table');
  const tbl = await text('#tab-content');
  assert.equal(await count('.table tbody tr'), 5);
  cells = await rowCells('Persiapan');
  assert.deepEqual(cells, ['Persiapan', '5', '4 Jan 2027', '8 Jan 2027', '4 Jan 2027', '8 Jan 2027', '0', 'Kritis']);
  cells = await rowCells('Pengadaan');
  assert.deepEqual(cells, ['Pengadaan', '3', '11 Jan 2027', '13 Jan 2027', '11 Jan 2027', '13 Jan 2027', '0', 'Kritis']);
  cells = await rowCells('Implementasi');
  assert.deepEqual(cells, ['Implementasi', '10', '14 Jan 2027', '27 Jan 2027', '14 Jan 2027', '27 Jan 2027', '0', 'Kritis']);
  cells = await rowCells('Pelatihan');
  assert.deepEqual(cells, ['Pelatihan', '2', '14 Jan 2027', '15 Jan 2027', '26 Jan 2027', '27 Jan 2027', '8 hari', 'Longgar']);
  cells = await rowCells('Serah Terima');
  assert.deepEqual(cells, ['Serah Terima Milestone', '0', '28 Jan 2027', '28 Jan 2027', '28 Jan 2027', '28 Jan 2027', '0', 'Kritis']);
  statText = await text('.stat-grid');
  assert.ok(statText.includes('Durasi total 18 hari kerja'));
  assert.ok(statText.includes('Perkiraan selesai 28 Jan 2027'));
  assert.ok(statText.includes('Deadline 1 Mar 2027'), 'deadline awal proyek uji tampil di tab Jalur Kritis');
  assert.ok(statText.includes('Aktivitas kritis 4 dari 5 aktivitas'));
  assert.ok(statText.includes('Tepat waktu'));
  assert.equal(await count('.chain-chip'), 4);
  assert.ok(tbl.includes('ES = tanggal mulai paling awal'));
  await shot('desktop-kritis.png', true);

  /* ---------- 10. Ringkasan + edit progres ---------- */
  log('Ringkasan: progres berbobot 24%, lalu ubah progres aktivitas Pelatihan menjadi 100% -> 33%');
  await clickTab('Ringkasan');
  statText = await text('.stat-grid');
  assert.ok(statText.includes('Progres 24%'));
  assert.ok(statText.includes('Aktivitas 5 1 milestone'));
  assert.ok(statText.includes('Anggota 2'));
  assert.ok(statText.includes('Durasi proyek 18 hari kerja'));
  assert.ok(statText.includes('Selesai 32 hari kalender lebih cepat dari deadline.'));
  assert.equal(await count('.chain-chip'), 4);
  await clickTab('Aktivitas');
  await clickRowAction('Pelatihan', 'edit-activity');
  await page.waitForSelector('#modal-form');
  assert.equal(await text('#modal-title'), 'Ubah Aktivitas');
  assert.equal(await page.$eval('#modal-form input[name="name"]', (el) => el.value), 'Pelatihan');
  assert.equal((await predState('Pengadaan')).checked, true);
  await setInput('progress', '100');
  await submitModal();
  await waitModalClosed();
  assert.equal((await rowCells('Pelatihan'))[6], '100%');
  await clickTab('Ringkasan');
  assert.ok((await text('.stat-grid')).includes('Progres 33%'));

  /* ---------- 11. Ubah info proyek + validasi deadline ---------- */
  log('Ubah info proyek: tolak deadline sebelum tanggal mulai, lalu geser deadline -> status Terlambat, lalu kembalikan');
  await clickAction('edit-project');
  await page.waitForSelector('#modal-form');
  assert.equal(await text('#modal-title'), 'Ubah Info Proyek');
  await setInput('name', 'Uji Proyek SI');
  await setInput('deadline', '2027-01-01');
  await submitModal();
  assert.match(await formError(), /Deadline tidak boleh sebelum tanggal mulai/);
  await setInput('deadline', '2027-01-20');
  await submitModal();
  await waitModalClosed();
  await waitText('.detail-side .badge', 'Terlambat');
  statText = await text('.stat-grid');
  assert.ok(statText.includes('Terlambat 8 hari kalender (6 hari kerja) dari deadline.'));
  await page.click('.panel [data-action="edit-project"]');
  await page.waitForSelector('#modal-form');
  await setInput('deadline', '2027-02-01');
  await submitModal();
  await waitModalClosed();
  await waitText('.detail-side .badge', 'Tepat waktu');
  assert.ok((await text('.stat-grid')).includes('Progres 33%'));

  /* ---------- 12. Persistensi setelah reload ---------- */
  log('Muat ulang halaman: data proyek, aktivitas, dan progres tetap tersimpan di browser');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => { const h = document.querySelector('.detail-title h1'); return !!h && h.textContent.trim() === 'Uji Proyek SI'; }, { timeout: 6000 });
  assert.ok((await text('.stat-grid')).includes('Progres 33%'));
  await clickTab('Aktivitas');
  assert.equal(await count('tr[data-activity-row]'), 5);
  await page.click('.back-link');
  await waitCount('.project-card', 3);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitCount('.project-card', 3);
  await openProjectCard('Uji Proyek SI');

  /* ---------- 13. Hapus aktivitas, anggota, proyek ---------- */
  log('Hapus aktivitas Pelatihan: baris dan pendahulu di aktivitas lain dibersihkan');
  await clickTab('Aktivitas');
  await page.evaluate(() => {
    const row = Array.from(document.querySelectorAll('tr')).find((r) => { const td = r.querySelector('td'); return td && td.textContent.trim().startsWith('Pelatihan'); });
    row.querySelector('[data-action="delete-activity"]').click();
  });
  await waitCount('tr[data-activity-row]', 4);
  assert.ok(dialogs.some((d) => d.includes('Hapus aktivitas "Pelatihan"')));
  assert.equal(await rowCells('Pelatihan'), null);
  assert.equal((await rowCells('Serah Terima'))[4], 'Implementasi');

  log('Hapus anggota Siti: aktivitas yang ditugaskan menjadi tanpa penanggung jawab');
  await clickTab('Anggota');
  await clickMemberAction('Siti', 'delete-member');
  await waitCount('.member-card', 1);
  assert.ok(dialogs.some((d) => d.includes('Hapus anggota "Siti"')));
  await clickTab('Aktivitas');
  cells = await rowCells('Pengadaan');
  assert.equal(cells[5], '—');

  log('Hapus aktivitas Implementasi: Serah Terima tidak lagi memiliki pendahulu; Gantt ikut berubah');
  await page.evaluate(() => {
    const row = Array.from(document.querySelectorAll('tr')).find((r) => { const td = r.querySelector('td'); return td && td.textContent.trim().startsWith('Implementasi'); });
    row.querySelector('[data-action="delete-activity"]').click();
  });
  await waitCount('tr[data-activity-row]', 3);
  await clickRowAction('Serah Terima', 'edit-activity');
  await page.waitForSelector('#modal-form');
  assert.equal(await count('.pred-item input:checked'), 0);
  await cancelModal();
  await clickTab('Gantt Chart');
  await page.waitForSelector('.gantt');
  assert.equal(await count('.g-bar'), 2);
  assert.equal(await count('.g-milestone'), 1);
  assert.equal(await count('.g-edge'), 1);

  log('Hapus proyek Uji Proyek SI: kembali ke beranda, tersisa 2 kartu');
  await clickTab('Ringkasan');
  await page.click('.panel [data-action="delete-project"]');
  await waitCount('.project-card', 2);
  assert.ok(dialogs.some((d) => d.includes('Hapus proyek "Uji Proyek SI"')));
  assert.equal(await text('h1'), 'Daftar Proyek');

  /* ---------- 14. Data contoh: semua tab ---------- */
  log('Buka proyek contoh pertama: Ringkasan, Aktivitas, Gantt (garis hari ini), Jaringan, Kritis');
  await openProjectCard('Pengadaan Sistem Informasi Akademik');
  assert.equal(await text('.detail-side .badge'), 'Tepat waktu');
  statText = await text('.stat-grid');
  assert.ok(statText.includes('Aktivitas 12 2 milestone'));
  assert.ok(statText.includes('Anggota 4'));
  assert.ok(statText.includes('Durasi proyek 55 hari kerja'));
  assert.ok(statText.includes('Selesai 5 hari kalender lebih cepat dari deadline.'));
  assert.ok(statText.includes('Progres 29%'));
  await shot('desktop-ringkasan.png', true);

  await clickTab('Aktivitas');
  assert.equal(await count('tr[data-activity-row]'), 12);
  cells = await rowCells('Pengembangan aplikasi');
  const expectedDev = await page.evaluate(() => {
    const p = PP.store.listProjects().find((x) => x.name === 'Pengadaan Sistem Informasi Akademik');
    const s = PP.schedule.computeSchedule(p.activities, p.startDate, p.deadline);
    const a = p.activities.find((x) => x.name === 'Pengembangan aplikasi');
    return { start: PP.utils.fmtDate(s.items[a.id].startDate), end: PP.utils.fmtDate(s.items[a.id].endDate) };
  });
  assert.equal(cells[1], '20 hari');
  assert.equal(cells[2], expectedDev.start);
  assert.equal(cells[3], expectedDev.end);
  assert.equal(cells[4], 'Penandatanganan kontrak');
  assert.equal(cells[5], 'Rina Wijaya Manajer Proyek Penyedia');

  await clickTab('Gantt Chart');
  await page.waitForSelector('.gantt');
  assert.equal(await count('.g-bar'), 10);
  assert.equal(await count('.g-milestone'), 2);
  assert.equal(await count('.g-edge'), 12);
  assert.equal(await count('.g-today'), 1, 'garis hari ini tampil pada proyek contoh');
  assert.equal(await count('.g-deadline'), 1, 'garis deadline tampil');
  assert.equal(await count('.g-day.weekend') > 0, true);
  await shot('desktop-gantt-contoh.png', true);

  await clickTab('Diagram Jaringan');
  assert.equal(await count('.net-node'), 12);
  assert.equal(await count('.net-edge'), 12);
  assert.equal(await count('.net-box.critical'), 11);

  await clickTab('Jalur Kritis');
  assert.equal(await count('.table tbody tr'), 12);
  cells = await rowCells('Pengadaan perangkat keras & jaringan');
  assert.equal(cells[6], '10 hari');
  assert.equal(cells[7], 'Longgar');
  cells = await rowCells('Uji coba pengguna (UAT)');
  assert.equal(cells[6], '0');
  assert.equal(cells[7], 'Kritis');
  assert.ok((await text('.stat-grid')).includes('Durasi total 55 hari kerja'));
  assert.ok((await text('.stat-grid')).includes('Aktivitas kritis 11 dari 12 aktivitas'));
  await shot('desktop-kritis-contoh.png', true);

  log('Proyek contoh kedua berstatus Terlambat dan menampilkan peringatan deadline');
  await page.click('.back-link');
  await waitCount('.project-card', 2);
  await openProjectCard('Pengadaan Sistem Informasi Keuangan');
  assert.equal(await text('.detail-side .badge'), 'Terlambat');
  statText = await text('.stat-grid');
  assert.match(statText, /Terlambat \d+ hari kalender \(\d+ hari kerja\) dari deadline\./);
  await clickTab('Gantt Chart');
  await page.waitForSelector('.gantt');
  assert.equal(await count('.g-today'), 1);
  assert.equal(await count('.g-deadline'), 1);
  assert.equal(await count('.g-bar'), 8);
  assert.equal(await count('.g-milestone'), 2);
  await page.click('.back-link');
  await waitCount('.project-card', 2);

  /* ---------- 15. Muat data contoh saat sudah ada proyek ---------- */
  log('Muat data contoh lagi saat sudah ada proyek: konfirmasi lalu 2 proyek contoh ditambahkan');
  await clickAction('load-sample');
  await waitCount('.project-card', 4);
  assert.ok(dialogs.some((d) => d.includes('Tambahkan 2 proyek contoh')));

  /* ---------- 16. Tampilan HP ---------- */
  log('Tampilan HP (390x844): tanpa gulir horizontal di beranda dan semua tab');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await waitCount('.project-card', 4);
  assert.ok((await pageOverflow()) <= 1, 'beranda tidak melebar di HP');
  await shot('mobile-home.png', true);
  await openProjectCard('Pengadaan Sistem Informasi Akademik');
  for (const tab of ['Ringkasan', 'Aktivitas', 'Anggota', 'Gantt Chart', 'Diagram Jaringan', 'Jalur Kritis']) {
    await clickTab(tab);
    await sleep(120);
    assert.ok((await pageOverflow()) <= 1, 'tab ' + tab + ' tidak melebar di HP');
    const fname = 'mobile-' + tab.toLowerCase().replace(/ /g, '-') + '.png';
    await shot(fname, true);
  }
  await clickTab('Aktivitas');
  assert.ok(await page.$eval('.table-wrap', (e) => e.scrollWidth > e.clientWidth), 'tabel aktivitas bisa digeser di HP');
  await shot('mobile-aktivitas.png', false);
  await clickTab('Gantt Chart');
  assert.ok(await page.$eval('.gantt-scroll', (e) => e.scrollWidth > e.clientWidth), 'Gantt bisa digeser di HP');
  await shot('mobile-gantt.png', false);
  await clickTab('Diagram Jaringan');
  assert.ok(await page.$eval('.net-wrap', (e) => e.scrollWidth > e.clientWidth), 'diagram jaringan bisa digeser di HP');

  log('Modal aktivitas di HP muat di layar dan tetap bisa dipakai');
  await clickTab('Aktivitas');
  await clickAction('new-activity');
  await page.waitForSelector('#modal-form');
  const box = await page.$eval('.modal', (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; });
  assert.ok(box.left >= 0 && box.right <= 390.5, 'modal tidak keluar layar');
  await shot('mobile-modal.png', false);
  await cancelModal();

  log('Hapus proyek dari kartu beranda di HP: konfirmasi dan kartu berkurang');
  await page.evaluate(() => { document.querySelector('.brand').click(); });
  await waitCount('.project-card', 4);
  assert.ok((await pageOverflow()) <= 1, 'beranda tidak melebar di HP');
  await page.evaluate(() => {
    const card = Array.from(document.querySelectorAll('.project-card')).find((c) => c.querySelector('h3').textContent.trim() === 'Pengadaan Sistem Informasi Keuangan');
    card.querySelector('[data-action="delete-project"]').click();
  });
  await waitCount('.project-card', 3);
  assert.ok(dialogs.some((d) => d.includes('Hapus proyek "Pengadaan Sistem Informasi Keuangan"')));

  log('Buka index.html langsung lewat file:// (tanpa server): aplikasi dan localStorage tetap berjalan');
  const fileUrl = require('node:url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
  await page.goto(fileUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  assert.equal(await text('h1'), 'Daftar Proyek');
  await waitCount('.project-card', 0);
  await clickAction('load-sample');
  await waitCount('.project-card', 2);

  /* ---------- 17. Tidak ada error JavaScript ---------- */
  log('Periksa error JavaScript di konsol dan halaman');
  assert.deepEqual(errors, [], 'tidak boleh ada error JavaScript: ' + errors.join(' | '));

  await browser.close();
  server.close();
  console.log('\nSEMUA ' + stepNo + ' LANGKAH UJI E2E LULUS. Tangkapan layar: ' + SHOTS);
}

main().catch(function (err) {
  console.error('\nUJI E2E GAGAL:', err && err.stack ? err.stack : err);
  process.exitCode = 1;
  setTimeout(function () { process.exit(1); }, 200);
});

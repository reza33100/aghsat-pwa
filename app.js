'use strict';
const $ = id => document.getElementById(id);
const MONTHS = 'فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند'.split(' ');
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const digits = s => s.replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776)
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[,٬\s]/g, '');
const money = n => n.toLocaleString('fa-IR') + ' تومان';

// هر ماه یک عدد است: سال × ۱۲ + (ماه − ۱)
const yearOf = i => Math.floor(i / 12);
const label = i => `${MONTHS[i % 12]} ${fa(yearOf(i))}`;
function currentMonth() {
  const p = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: 'numeric' })
    .formatToParts(new Date());
  const get = t => parseInt(p.find(x => x.type === t).value, 10);
  return get('year') * 12 + get('month') - 1;
}

let db, items = [], now = currentMonth(), selected = now, editing = null;
const opened = new Set();

/* ---------- ذخیره‌سازی ---------- */
function openDB() {
  return new Promise((ok, fail) => {
    const r = indexedDB.open('aghsat', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
function write(action) {
  return new Promise((ok, fail) => {
    const t = db.transaction('items', 'readwrite');
    action(t.objectStore('items'));
    t.oncomplete = ok;
    t.onabort = () => fail(t.error);
  });
}
async function reload() {
  items = await new Promise((ok, fail) => {
    const r = db.transaction('items').objectStore('items').getAll();
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
  render();
}
async function save(action) {
  try { await write(action); await reload(); return true; }
  catch { alert('ذخیره انجام نشد. فضای گوشی را بررسی کنید.'); return false; }
}
function toggle(item, month) {
  const paid = item.paid.includes(month) ? item.paid.filter(m => m !== month) : [...item.paid, month];
  save(s => s.put({ ...item, paid }));
}

/* ---------- نمایش ---------- */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function button(text, onClick, cls) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = onClick;
  return b;
}
function coupon({ item, month }) {
  const done = item.paid.includes(month), late = !done && month < now;
  const card = el('div', 'coupon' + (done ? ' done' : late ? ' late' : ''));
  const info = el('div', 'info');
  info.append(el('b', '', item.title), el('span', 'amount', money(item.amount)),
    el('span', '', label(month) + (late ? '، پرداخت‌نشده از قبل' : '')));
  const b = button(done ? '✓ پرداخت‌شده' : 'پرداخت شد', () => toggle(item, month), 'stub');
  if (done) b.title = 'برای لغو پرداخت بزنید';
  card.append(info, b);
  return card;
}
function renderHome() {
  const due = [], ahead = [], done = [];
  const future = selected > now;
  for (const item of items) {
    for (let m = item.start; m <= item.end; m++) {
      const paid = item.paid.includes(m);
      if (m === selected && paid) done.push({ item, month: m });
      else if (paid) continue;
      else if (future && m === selected) ahead.push({ item, month: m });
      else if (m <= Math.min(selected, now)) due.push({ item, month: m });
    }
  }
  const home = $('home');
  home.replaceChildren();
  let monthSum = 0, restSum = 0;
  for (const item of items)
    for (let m = Math.max(item.start, selected); m <= item.end; m++)
      if (!item.paid.includes(m)) { restSum += item.amount; if (m === selected) monthSum += item.amount; }
  const sums = el('div', 'sums');
  for (const [t, v] of [['مانده قسط این ماه', monthSum], ['مانده کل ماه‌های باقیمانده', restSum]]) {
    const box = el('div');
    box.append(el('span', '', t), el('b', '', money(v)));
    sums.append(box);
  }
  home.append(sums);
  const group = (title, list) => {
    if (list.length) home.append(el('h2', '', title), ...list.sort((a, b) => a.month - b.month).map(coupon));
  };
  group('اقساط ' + label(selected), ahead);
  group(future ? 'پرداخت‌نشده تا امروز' : 'در انتظار پرداخت', due);
  if (!due.length && !ahead.length)
    home.append(el('p', 'empty', items.length ? 'قسط پرداخت‌نشده‌ای برای نمایش نیست.' : 'هنوز قسطی ثبت نشده است. «قسط جدید» را بزنید.'));
  group('پرداخت‌شده‌های ' + label(selected), done);
}
function renderList() {
  const list = $('list');
  list.replaceChildren();
  if (!items.length) list.append(el('p', 'empty', 'هنوز قسطی ثبت نشده است.'));
  for (const item of [...items].sort((a, b) => a.title.localeCompare(b.title, 'fa'))) {
    const card = el('div', 'item');
    const row = el('div', 'row');
    row.append(
      button('نوبت‌ها', () => { opened.has(item.id) ? opened.delete(item.id) : opened.add(item.id); renderList(); }),
      button('ویرایش', () => openForm(item)),
      button('حذف', () => {
        if (confirm(`قسط «${item.title}» و همه نوبت‌های آن حذف شود؟`)) save(s => s.delete(item.id));
      }, 'danger'));
    card.append(el('b', '', item.title),
      el('p', '', `${money(item.amount)}، از ${label(item.start)} تا ${label(item.end)}`), row);
    if (opened.has(item.id)) {
      const grid = el('div', 'months');
      for (let m = item.start; m <= item.end; m++) {
        const done = item.paid.includes(m);
        grid.append(button(`${done ? '✓' : '○'} ${label(m)}`, () => toggle(item, m), done ? 'yes' : ''));
      }
      card.append(grid);
    }
    list.append(card);
  }
}
function fillYears(select, value) {
  const years = [yearOf(now), yearOf(value), ...items.flatMap(i => [yearOf(i.start), yearOf(i.end)])];
  select.replaceChildren();
  for (let y = Math.min(...years) - 5; y <= Math.max(...years) + 15; y++) select.add(new Option(fa(y), y));
  select.value = yearOf(value);
}
function render() {
  $('title').textContent = label(selected);
  $('selMonth').value = selected % 12;
  fillYears($('selYear'), selected);
  renderHome();
  renderList();
}

/* ---------- فرم ---------- */
function openForm(item) {
  editing = item || null;
  $('formTitle').textContent = item ? 'ویرایش قسط' : 'قسط جدید';
  $('fTitle').value = item?.title ?? '';
  $('fAmount').value = item ? item.amount.toLocaleString('en-US') : '';
  for (const [p, v] of [['s', item?.start ?? now], ['e', item?.end ?? now]]) {
    $(p + 'm').value = v % 12;
    fillYears($(p + 'y'), v);
  }
  $('error').textContent = '';
  $('dlg').showModal();
}
$('fAmount').oninput = e => {
  const n = digits(e.target.value).replace(/\D/g, '');
  e.target.value = n ? Number(n).toLocaleString('en-US') : '';
};
$('form').onsubmit = async e => {
  e.preventDefault();
  const title = $('fTitle').value.trim();
  const amount = Number(digits($('fAmount').value));
  const start = +$('sy').value * 12 + +$('sm').value;
  const end = +$('ey').value * 12 + +$('em').value;
  const error = !title ? 'عنوان را وارد کنید.'
    : !(amount > 0 && Number.isSafeInteger(amount)) ? 'مبلغ را درست وارد کنید.'
    : end < start ? 'ماه پایان نباید قبل از ماه شروع باشد.' : '';
  $('error').textContent = error;
  if (error) return;
  // وضعیت پرداخت‌ها هنگام ویرایش حفظ می‌شود
  const item = { id: editing?.id ?? Date.now().toString(36) + Math.random().toString(36).slice(2),
    title, amount, start, end, paid: editing?.paid ?? [] };
  if (await save(s => s.put(item))) $('dlg').close();
};

/* ---------- پشتیبان ---------- */
$('export').onclick = () => {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'aghsat', version: 1, items })], { type: 'application/json' }));
  a.download = `aghsat-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
const valid = i => i && typeof i.id === 'string' && typeof i.title === 'string' &&
  [i.amount, i.start, i.end].every(Number.isSafeInteger) && i.start > 12000 && i.end >= i.start &&
  i.end < 20000 && i.end - i.start < 600 && Array.isArray(i.paid) && i.paid.every(Number.isSafeInteger);
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'aghsat' || !Array.isArray(data.items) || !data.items.every(valid)) throw 0;
    if (!confirm('همه اطلاعات فعلی با اطلاعات این پشتیبان جایگزین شود؟')) return;
    if (await save(s => { s.clear(); data.items.forEach(i => s.put(i)); })) alert('بازیابی انجام شد.');
  } catch { alert('این فایل پشتیبان معتبر نیست.'); }
};

/* ---------- پیمایش و شروع ---------- */
const go = m => { selected = m; render(); scrollTo(0, 0); };
function tab(manage) {
  $('home').hidden = manage;
  $('manage').hidden = !manage;
  document.querySelector('header').hidden = manage;
  $('tabHome').classList.toggle('on', !manage);
  $('tabManage').classList.toggle('on', manage);
  scrollTo(0, 0);
}
for (const id of ['selMonth', 'sm', 'em']) MONTHS.forEach((m, i) => $(id).add(new Option(m, i)));
$('prev').onclick = () => go(selected - 1);
$('next').onclick = () => go(selected + 1);
$('today').onclick = () => go(now);
$('selMonth').onchange = $('selYear').onchange = () => go(+$('selYear').value * 12 + +$('selMonth').value);
$('add').onclick = () => openForm();
$('cancel').onclick = () => $('dlg').close();
$('tabHome').onclick = () => tab(false);
$('tabManage').onclick = () => tab(true);
document.addEventListener('visibilitychange', () => {
  const m = currentMonth();
  if (!document.hidden && db && m !== now) {
    if (selected === now) selected = m;
    now = m;
    render();
  }
});
openDB().then(d => { db = d; return reload(); })
  .catch(() => alert('حافظه برنامه باز نشد. از Chrome در حالت عادی (نه ناشناس) استفاده کنید.'));
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

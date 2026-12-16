// Shared storage and helpers (used by both pages)
const KEY = 'dinedesk';
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const day = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const money = n => esc(db.settings.currency) + Number(n).toFixed(2);
const sum = list => list.reduce((t, x) => t + x.total, 0);
const lineTotal = items => items.reduce((t, i) => t + i.price * i.qty, 0);
const dot = i => `<span class="${i.veg === 'Veg' ? 'veg' : 'nonveg'}" title="${esc(i.veg)}"></span>`;

function seed() {
  const item = (id, name, cat, price, veg, desc) => ({ id, name, cat, price, veg, desc, available: true, img: '' });
  const items = [
    item('i1', 'Paneer Tikka', 'Starters', 220, 'Veg', 'Char-grilled cottage cheese'),
    item('i2', 'Chicken 65', 'Starters', 260, 'Non-veg', 'Spicy fried chicken'),
    item('i3', 'Veg Biryani', 'Mains', 200, 'Veg', 'Basmati rice with vegetables'),
    item('i4', 'Chicken Biryani', 'Mains', 280, 'Non-veg', 'Hyderabadi dum style'),
    item('i5', 'Masala Dosa', 'Mains', 90, 'Veg', 'Crisp dosa with potato masala'),
    item('i6', 'Filter Coffee', 'Drinks', 40, 'Veg', 'South Indian decoction'),
    item('i7', 'Sweet Lassi', 'Drinks', 70, 'Veg', 'Chilled curd drink')];
  const sales = [], orders = [];
  for (let n = 0; n < 7; n++) {
    const time = new Date(Date.now() - (6 - n) * 864e5).toISOString();
    const lines = [{ ...items[n], qty: 2 }, { ...items[5], qty: 2 }];
    const sub = lineTotal(lines), gst = sub * 0.05;
    sales.push({ id: uid() + n, no: 'INV-' + (1001 + n), time, name: 'Walk-in', phone: '', table: '1', type: 'Dine-in', items: lines, sub, discount: 0, gstRate: 5, gst, total: sub + gst, pay: ['Cash', 'UPI', 'Card'][n % 3] });
    orders.push({ id: 'o' + n, no: 101 + n, table: '1', type: 'Dine-in', items: lines, total: sub + gst, time, status: 'Completed', billed: true });
  }
  return {
    settings: { name: 'Green Leaf Café', logo: '', address: 'Main Road, Hyderabad', phone: '9000000000', gstin: '', gst: 5, currency: '₹', footer: 'Thank you, visit again!', hours: '8 AM to 10 PM', url: '' },
    categories: ['Starters', 'Mains', 'Drinks'], items, sales, orders, reservations: [],
    tables: [2, 2, 4, 4, 6, 8].map((seats, i) => ({ id: 't' + i, no: String(i + 1), seats, status: 'Available' })),
    seq: { inv: 1008, order: 108 }
  };
}

let db;
function load() {
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
  if (!db) { db = seed(); save(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch { alert('Browser storage is full or blocked. Use smaller images.'); return false; }
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(t.timer); t.timer = setTimeout(() => t.style.display = 'none', 2500);
}
function addOrder(table, type, items, total) {
  const order = { id: uid(), no: db.seq.order++, table, type, items, total, time: new Date().toISOString(), status: 'Pending', billed: false };
  db.orders.push(order);
  const t = db.tables.find(t => t.no === table);
  if (t && type === 'Dine-in') t.status = 'Occupied';
  return order;
}
load();

// Admin app: each page is a function that returns HTML
const PAGES = { dashboard: ['Dashboard', 'layout-dashboard'], billing: ['Billing', 'receipt'], tables: ['Tables', 'armchair'], reservations: ['Reservations', 'calendar'], menu: ['Menu Management', 'utensils'], digital: ['Digital Menu', 'qr-code'], orders: ['Orders', 'chef-hat'], sales: ['Sales History', 'history'], settings: ['Settings', 'settings'] };
const newBill = () => ({ items: [], table: '', type: 'Dine-in', name: '', phone: '', discount: 0, gstRate: db.settings.gst, pay: 'Cash', orderId: null });
let page = 'dashboard', bill = newBill(), search = '', from = '', to = '', chart;

const btn = (label, act, id = '', cls = 'alt') => `<button type="button" class="btn ${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const options = (list, value) => list.map(o => `<option ${String(o) === String(value) ? 'selected' : ''}>${esc(o)}</option>`).join('');
const grid = (heads, rows) => `<div class="scroll"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('') || `<tr><td colspan="${heads.length}">Nothing here yet.</td></tr>`}</table></div>`;
const tr = cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
const card = (label, value) => `<div class="card">${label}<div class="big">${value}</div></div>`;
const when = t => new Date(t).toLocaleString();
const byId = (list, id) => db[list].find(x => x.id === id);

function totals() {
  const sub = lineTotal(bill.items), discount = sub * bill.discount / 100;
  const gst = (sub - discount) * bill.gstRate / 100;
  return { sub, discount, gst, total: sub - discount + gst };
}
function totalsHtml() {
  const t = totals();
  return `Subtotal ${money(t.sub)}<br>Discount −${money(t.discount)}<br>GST ${money(t.gst)}<div class="big">Total ${money(t.total)}</div>`;
}
function itemCards() {
  return db.items.filter(i => i.available && i.name.toLowerCase().includes(search.toLowerCase()))
    .map(i => `<div class="card">${i.img ? `<img src="${esc(i.img)}" alt="">` : ''}<div>${dot(i)}${esc(i.name)}</div><div class="row spread">${money(i.price)}${btn('Add', 'add', i.id, '')}</div></div>`).join('') || 'No matching items.';
}

const views = {
  dashboard() {
    const sales = db.sales.filter(s => day(new Date(s.time)) === day());
    const count = s => db.tables.filter(t => t.status === s).length;
    const upcoming = db.reservations.filter(r => r.date >= day() && ['Pending', 'Confirmed'].includes(r.status)).length;
    return `<div class="grid">${card("Today's sales", money(sum(sales)))}${card("Today's orders", db.orders.filter(o => day(new Date(o.time)) === day()).length)}${card('Available tables', count('Available'))}${card('Occupied tables', count('Occupied'))}${card('Upcoming reservations', upcoming)}</div>
    <div class="card"><h3>Sales, last 7 days</h3><canvas id="chart" height="90"></canvas></div><h3>Recent orders</h3>` +
      grid(['Order', 'Table', 'Total', 'Status'], db.orders.slice(-5).reverse().map(o => tr(['#' + o.no, esc(o.table || 'Takeaway'), money(o.total), o.status])));
  },
  billing() {
    const field = (label, key, type = 'text', extra = '') => `<label>${label}<input type="${type}" data-bill="${key}" value="${esc(bill[key])}" ${extra}></label>`;
    return `<div class="pos"><div><input id="search" type="search" placeholder="Search food items" value="${esc(search)}"><div class="grid" id="items">${itemCards()}</div></div>
    <div class="card"><h3>Current bill</h3>
    <label>Order type<select data-bill="type">${options(['Dine-in', 'Takeaway'], bill.type)}</select></label>
    <label>Table<select data-bill="table"><option value="">Select table</option>${options(db.tables.map(t => t.no), bill.table)}</select></label>
    ${field('Customer name (optional)', 'name')}${field('Phone (for WhatsApp bill)', 'phone', 'tel')}
    ${bill.items.map(i => `<div class="row spread"><span>${esc(i.name)}</span><span>${btn('−', 'less', i.id)} ${i.qty} ${btn('+', 'more', i.id)} ${btn('✕', 'drop', i.id, 'del')}</span></div>`).join('') || '<p>Add items to start a bill.</p>'}
    ${field('Discount %', 'discount', 'number', 'min="0" max="100"')}${field('GST %', 'gstRate', 'number', 'min="0" max="100"')}
    <label>Payment<select data-bill="pay">${options(['Cash', 'UPI', 'Card'], bill.pay)}</select></label>
    <div id="totals">${totalsHtml()}</div>
    <div class="row">${btn('Payment done', 'pay', '', '')}${bill.orderId ? '' : btn('Send to kitchen', 'kitchen')}${btn('Clear', 'clear', '', 'del')}</div></div></div>`;
  },
  tables() {
    return btn('Add table', 'editTable', '', '') + `<p></p><div class="grid">${db.tables.map(t => `<div class="card ${t.status}"><h3>Table ${esc(t.no)}</h3>${t.seats} seats<br><select data-status="tables" data-id="${t.id}">${options(['Available', 'Occupied', 'Reserved'], t.status)}</select><div class="row">${btn('Edit', 'editTable', t.id)}${btn('Delete', 'delTable', t.id, 'del')}</div></div>`).join('')}</div>`;
  },
  reservations() {
    return btn('New reservation', 'editRes', '', '') + grid(['Customer', 'When', 'Guests', 'Table', 'Requests', 'Status', 'Actions'],
      [...db.reservations].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(r => tr([`${esc(r.name)}<br>${esc(r.phone)}`, `${r.date} ${r.time}`, r.guests, esc(r.table), esc(r.notes), r.status,
        ['Cancelled', 'Completed'].includes(r.status) ? '' : btn('Confirm', 'confirmRes', r.id) + btn('Edit', 'editRes', r.id) + btn('Complete', 'doneRes', r.id) + btn('Cancel', 'cancelRes', r.id, 'del')])));
  },
  menu() {
    return `<div class="row">${btn('Add item', 'editItem', '', '')}${btn('Add category', 'addCat')}</div><div class="row">${db.categories.map(c => btn(esc(c) + ' ✕', 'delCat', c)).join('')}</div>` +
      grid(['Item', 'Category', 'Price', 'Available', 'Actions'], db.items.map(i => tr([dot(i) + esc(i.name), esc(i.cat), money(i.price), btn(i.available ? 'Yes' : 'No', 'toggleItem', i.id), btn('Edit', 'editItem', i.id) + btn('Delete', 'delItem', i.id, 'del')])));
  },
  digital() {
    return `<div class="card"><p><a href="${esc(window.menuLink || 'menu.html')}" target="_blank">Open the digital menu</a></p><label>Public menu URL<input id="url" type="url" placeholder="https://yoursite.com/menu.html" value="${esc(db.settings.url)}"></label>${btn('Generate QR code', 'qr', '', '')}<div id="qr" class="row"></div><p>Customer phones can only use the QR code after you host the site. Orders reach this dashboard from their phones only once a shared backend (such as Supabase) is connected. LocalStorage stays on one browser.</p></div>`;
  },
  orders() {
    return `<div class="grid">${[...db.orders].reverse().map(o => `<div class="card order ${o.status}"><h3>#${o.no}, ${o.table ? 'Table ' + esc(o.table) : 'Takeaway'}</h3>${when(o.time)}<br>${o.items.map(i => `${i.qty} × ${esc(i.name)}`).join('<br>')}<div class="big">${money(o.total)}</div><select data-status="orders" data-id="${o.id}">${options(['Pending', 'Preparing', 'Ready', 'Served', 'Completed'], o.status)}</select><div class="row">${btn('Print KOT', 'kot', o.id)}${o.billed ? 'Paid' : btn('Bill', 'billOrder', o.id, '')}</div></div>`).join('')}</div>`;
  },
  sales() {
    const list = filtered(), month = day().slice(0, 7);
    return `<div class="grid">${card('Today', money(sum(db.sales.filter(s => day(new Date(s.time)) === day()))))}${card('This month', money(sum(db.sales.filter(s => day(new Date(s.time)).startsWith(month)))))}${card('Shown below', money(sum(list)))}</div>
    <div class="row">From <input type="date" id="from" value="${from}"> To <input type="date" id="to" value="${to}">${btn('Export CSV', 'csv')}</div>` +
      grid(['Invoice', 'Date', 'Customer', 'Table', 'Total', 'Payment', 'Actions'], list.map(s => tr([s.no, when(s.time), esc(s.name), esc(s.table || 'Takeaway'), money(s.total), s.pay, btn('View', 'viewInv', s.id) + btn('Print', 'printInv', s.id)])));
  },
  settings() {
    const s = db.settings;
    const labels = { name: 'Restaurant name', address: 'Address', phone: 'Contact number', gstin: 'GSTIN', gst: 'GST %', currency: 'Currency symbol', footer: 'Invoice footer', hours: 'Opening hours' };
    return `<form id="settings" class="card">${Object.entries(labels).map(([k, l]) => `<label>${l}<input name="${k}" value="${esc(s[k])}" ${k === 'gst' ? 'type="number" min="0" max="100" step="0.01" required' : ['name', 'currency'].includes(k) ? 'required' : ''}></label>`).join('')}
    ${s.logo ? `<p>Current logo<br><img src="${esc(s.logo)}" alt="Saved logo" style="max-height:80px;max-width:200px"><br>${btn('Remove logo', 'removeLogo', '', 'del')}</p>` : ''}<label>${s.logo ? 'Change logo' : 'Logo'}<input type="file" name="logo" accept="image/*"></label><button class="btn">Save settings</button> ${btn('Reset demo data', 'reset', '', 'del')}</form>`;
  }
};

function filtered() {
  return db.sales.filter(s => { const d = day(new Date(s.time)); return (!from || d >= from) && (!to || d <= to); }).reverse();
}
function render() {
  if (db.settings.logo) logo.src = db.settings.logo;
  $('#title').textContent = PAGES[page][0];
  $('#side h2').innerHTML = (db.settings.logo ? `<img src="${esc(db.settings.logo)}" alt="" style="max-width:100%;max-height:60px;background:#fff;border-radius:6px;display:block">` : '') + esc(db.settings.name);
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, [name, icon]]) => `<button data-page="${k}" class="${k === page ? 'on' : ''}"><i data-lucide="${icon}"></i>${name}</button>`).join('');
  $('#view').innerHTML = views[page]();
  window.lucide?.createIcons();
  chart?.destroy(); chart = null;
  if (page === 'dashboard' && window.Chart) {
    const days = [6, 5, 4, 3, 2, 1, 0].map(n => day(new Date(Date.now() - n * 864e5)));
    chart = new Chart($('#chart'), { type: 'bar', data: { labels: days.map(d => d.slice(5)), datasets: [{ label: 'Sales', data: days.map(d => sum(db.sales.filter(s => day(new Date(s.time)) === d))), backgroundColor: '#14432f' }] } });
  }
}
function commit(msg) { save(); render(); if (msg) toast(msg); }

// Popup form. fields: [name, label, type, options]. onSave returns an error message or nothing.
function modal(title, fields, values, onSave) {
  const m = $('#modal');
  m.innerHTML = `<form><h3>${title}</h3>${fields.map(([n, l, type = 'text', opts]) => {
    const v = values[n] ?? '', req = ['notes', 'desc', 'img'].includes(n) ? '' : 'required';
    const input = type === 'select' ? `<select name="${n}" ${req}>${options(opts, v)}</select>`
      : type === 'file' ? `<input type="file" name="${n}" accept="image/*">`
      : `<input type="${type}" name="${n}" value="${esc(v)}" ${req} ${type === 'number' ? 'min="1" step="any"' : ''} ${type === 'tel' ? 'pattern="[0-9]{10}" title="10 digit number"' : ''}>`;
    return `<label>${l}${input}</label>`;
  }).join('')}<button class="btn">Save</button> <button type="button" class="btn alt" onclick="this.closest('dialog').close()">Close</button></form>`;
  m.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    for (const k in data) {
      if (data[k] instanceof File) data[k] = data[k].size ? await shrink(data[k]) : values[k] || '';
      else data[k] = data[k].trim();
    }
    const error = onSave(data);
    if (error) return toast(error);
    m.close(); commit('Saved');
  };
  m.showModal();
}
// Resize uploads so they fit in LocalStorage
function shrink(file, type = 'image/jpeg') {
  return new Promise(done => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), k = Math.min(1, 400 / img.width);
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); done(c.toDataURL(type, 0.7));
    };
    img.onerror = () => { toast('That image could not be read'); done(''); };
    img.src = URL.createObjectURL(file);
  });
}
function upsert(list, old, data) {
  if (old) Object.assign(old, data); else db[list].push({ id: uid(), ...data });
}
function printHtml(html) { $('#print').innerHTML = html; setTimeout(() => window.print(), 100); }
function invoice(s) {
  const c = db.settings;
  return `<center>${c.logo ? `<img src="${esc(c.logo)}" alt=""><br>` : ''}<h3>${esc(c.name)}</h3>${esc(c.address)}<br>${esc(c.phone)}${c.gstin ? '<br>GSTIN: ' + esc(c.gstin) : ''}</center>
  <p>${s.no}<br>${when(s.time)}<br>${esc(s.name)} ${esc(s.phone)}<br>${s.type}${s.table ? ', Table ' + esc(s.table) : ''}</p>
  ${grid(['Item', 'Qty', 'Amount'], s.items.map(i => tr([esc(i.name), i.qty, money(i.price * i.qty)])))}
  <p>Subtotal ${money(s.sub)}<br>Discount ${money(s.discount)}<br>GST (${s.gstRate}%) ${money(s.gst)}<br><b>Total ${money(s.total)}</b><br>Paid by ${s.pay}</p><center>${esc(c.footer)}</center>`;
}
// PDF library, loaded once
document.head.append(Object.assign(document.createElement('script'), { src: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js' }));
const logo = new Image();

// The receipt is drawn on a canvas so that ₹ and Indian-language names print correctly
function billPdf(s) {
  const c = db.settings, amount = n => c.currency + Number(n).toFixed(2);
  const rows = [[c.name, '', 'title'], [c.address, '', 'mid'], [c.phone, '', 'mid'], c.gstin && ['GSTIN: ' + c.gstin, '', 'mid'], [''],
    ['Invoice ' + s.no], [when(s.time)], [`${s.name} ${s.phone}`], [s.type + (s.table ? ', Table ' + s.table : '')], [''],
    ...s.items.map(i => [`${i.qty} x ${i.name}`, amount(i.price * i.qty)]), [''],
    ['Subtotal', amount(s.sub)], s.discount && ['Discount', '-' + amount(s.discount)], [`GST (${s.gstRate}%)`, amount(s.gst)],
    ['Total', amount(s.total), 'title'], ['Paid by ' + s.pay], [''], [c.footer, '', 'mid']].filter(Boolean);
  const top = logo.complete && logo.naturalWidth ? 110 : 20;
  const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = top + rows.length * 34 + 30;
  const x = canvas.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 600, canvas.height); x.fillStyle = '#000';
  if (top > 20) { const w = Math.min(240, logo.naturalWidth * 90 / logo.naturalHeight); x.drawImage(logo, 300 - w / 2, 10, w, 90); }
  rows.forEach(([left, right, style], n) => {
    const y = top + n * 34 + 26;
    x.font = `${style === 'title' ? 'bold 28px' : '22px'} sans-serif`;
    x.textAlign = style === 'mid' || (style === 'title' && !right) ? 'center' : 'left';
    x.fillText(left, x.textAlign === 'center' ? 300 : 24, y, right ? 380 : 552);
    if (right) { x.textAlign = 'right'; x.fillText(right, 576, y, 180); }
  });
  const height = Math.max(80, canvas.height * 80 / 600);
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: [80, height] });
  doc.addImage(canvas.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 80, canvas.height * 80 / 600);
  return doc;
}
// Uploads the PDF and opens the customer's chat with the message typed in
function sendBill(s) {
  if (!/^\d{10}$/.test(s.phone)) return toast('No customer phone number on this bill');
  if (!window.uploadBill) return toast('Bill links work only on the signed-in online site');
  if (!window.jspdf) return toast('PDF tool not loaded. Check the internet and try again.');
  if (!s.code) { // long random name, so bill links cannot be guessed
    s.code = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
    save();
  }
  const { link, done } = uploadBill(s.code + '.pdf', billPdf(s).output('blob'));
  done.catch(e => alert('The PDF did not upload, so the link will not work yet: ' + e.message + '\nOpen the bill and send it again.'));
  const c = db.settings, symbol = c.currency === '₹' ? 'Rs.' : c.currency;
  const date = new Date(s.time).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const text = `Dear ${s.name === 'Walk-in' ? 'Customer' : s.name},

Thank you for your recent order at ${c.name}!
Your invoice is now available. 🪄

💰 Amount : ${symbol}${Number(s.total.toFixed(2))}
📅 Date : ${date}
🔗 View Invoice : ${link}

How was your experience with your order at ${c.name} today?`;
  window.open(`https://api.whatsapp.com/send?phone=91${s.phone}&text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
function showInvoice(s) {
  const m = $('#modal');
  m.innerHTML = `${invoice(s)}<div class="row">${btn('Send on WhatsApp', 'sendInv', s.id, '')}${btn('Print', 'printInv', s.id)}<form method="dialog"><button class="btn alt">Close</button></form></div>`;
  if (!m.open) m.showModal();
}
function billError() {
  if (!bill.items.length) return 'Add at least one item';
  if (bill.type === 'Dine-in' && !bill.table) return 'Select a table';
  if (bill.phone && !/^\d{10}$/.test(bill.phone)) return 'Enter a 10 digit phone number';
  if ([bill.discount, bill.gstRate].some(v => !(v >= 0 && v <= 100))) return 'Discount and GST must be 0 to 100';
}
function qty(id, change) {
  const line = bill.items.find(i => i.id === id);
  line.qty += change;
  if (line.qty < 1) bill.items = bill.items.filter(i => i !== line);
  render();
}
function setRes(id, status, tableStatus) {
  const r = byId('reservations', id), t = db.tables.find(t => t.no === r.table);
  r.status = status;
  if (t && r.date === day() && t.status !== 'Occupied') t.status = tableStatus;
  commit('Reservation ' + status.toLowerCase());
}
function remove(list, id, what) {
  if (!confirm(`Delete this ${what}?`)) return;
  db[list] = db[list].filter(x => x.id !== id); commit('Deleted');
}

const actions = {
  add(id) {
    const line = bill.items.find(i => i.id === id), i = byId('items', id);
    if (line) line.qty++; else bill.items.push({ id, name: i.name, price: i.price, qty: 1 });
    render();
  },
  more: id => qty(id, 1),
  less: id => qty(id, -1),
  drop: id => { bill.items = bill.items.filter(i => i.id !== id); render(); },
  clear() { if (confirm('Clear the current bill?')) { bill = newBill(); render(); } },
  kitchen() {
    const error = billError(); if (error) return toast(error);
    const o = addOrder(bill.type === 'Dine-in' ? bill.table : '', bill.type, bill.items, totals().total);
    bill = newBill(); commit(`Order #${o.no} sent to kitchen`);
  },
  pay() {
    const error = billError(); if (error) return toast(error);
    const table = bill.type === 'Dine-in' ? bill.table : '', t = totals();
    const sale = { id: uid(), no: 'INV-' + db.seq.inv++, time: new Date().toISOString(), name: bill.name || 'Walk-in', phone: bill.phone, table, type: bill.type, items: bill.items, ...t, gstRate: bill.gstRate, pay: bill.pay };
    const order = byId('orders', bill.orderId) || addOrder(table, bill.type, bill.items, t.total);
    Object.assign(order, { billed: true, total: t.total, items: bill.items, table, type: bill.type });
    const seat = db.tables.find(x => x.no === table);
    if (seat && !db.orders.some(o => !o.billed && o.table === table)) seat.status = 'Available';
    db.sales.push(sale); bill = newBill(); commit('Bill saved');
    if (sale.phone) sendBill(sale);
    showInvoice(sale);
  },
  billOrder(id) {
    const o = byId('orders', id);
    bill = { ...newBill(), items: o.items.map(i => ({ ...i })), table: o.table, type: o.type, orderId: id };
    page = 'billing'; render();
  },
  kot(id) {
    const o = byId('orders', id);
    printHtml(`<h2>Kitchen Order #${o.no}</h2><p>${o.table ? 'Table ' + esc(o.table) : 'Takeaway'}<br>${when(o.time)}</p>${grid(['Qty', 'Item'], o.items.map(i => tr([i.qty, esc(i.name)])))}`);
  },
  editTable(id) {
    const old = byId('tables', id);
    modal('Table', [['no', 'Table number'], ['seats', 'Seats', 'number']], old || {}, d => {
      if (db.tables.some(t => t.no === d.no && t !== old)) return 'That table number already exists';
      if (old) db.reservations.forEach(r => { if (r.table === old.no) r.table = d.no; });
      upsert('tables', old, old ? d : { ...d, status: 'Available' });
    });
  },
  delTable(id) {
    const no = byId('tables', id).no;
    if (db.orders.some(o => !o.billed && o.table === no) || db.reservations.some(r => r.table === no && ['Pending', 'Confirmed'].includes(r.status))) return toast('Table has an open order or reservation');
    remove('tables', id, 'table');
  },
  editRes(id) {
    const old = byId('reservations', id);
    modal('Reservation', [['name', 'Customer name'], ['phone', 'Mobile number', 'tel'], ['date', 'Date', 'date'], ['time', 'Time', 'time'], ['guests', 'Guests', 'number'], ['table', 'Table', 'select', db.tables.map(t => t.no)], ['notes', 'Special requests']], old || { date: day() }, d => {
      const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
      if (new Date(d.date + 'T' + d.time) < new Date()) return 'Choose a future date and time';
      if (+d.guests > db.tables.find(t => t.no === d.table).seats) return 'Too many guests for this table';
      // Each booking holds the table for 90 minutes
      if (db.reservations.some(r => r !== old && r.table === d.table && ['Pending', 'Confirmed'].includes(r.status) && Math.abs(new Date(r.date + 'T' + r.time) - new Date(d.date + 'T' + d.time)) < 90 * 60000)) return 'This table is already booked within 90 minutes of that time';
      upsert('reservations', old, old ? d : { ...d, status: 'Pending' });
    });
  },
  confirmRes: id => setRes(id, 'Confirmed', 'Reserved'),
  doneRes: id => setRes(id, 'Completed', 'Available'),
  cancelRes: id => { if (confirm('Cancel this reservation?')) setRes(id, 'Cancelled', 'Available'); },
  addCat() {
    modal('Category', [['name', 'Category name']], {}, d => {
      if (db.categories.includes(d.name)) return 'Category already exists';
      db.categories.push(d.name);
    });
  },
  delCat(name) {
    if (db.items.some(i => i.cat === name)) return toast('Move or delete its items first');
    if (confirm('Delete this category?')) { db.categories = db.categories.filter(c => c !== name); commit('Deleted'); }
  },
  editItem(id) {
    if (!db.categories.length) return toast('Add a category first');
    const old = byId('items', id);
    modal('Food item', [['name', 'Name'], ['desc', 'Description'], ['cat', 'Category', 'select', db.categories], ['price', 'Price', 'number'], ['veg', 'Type', 'select', ['Veg', 'Non-veg']], ['img', 'Image', 'file']], old || {}, d => {
      d.price = +d.price;
      upsert('items', old, old ? d : { ...d, available: true });
    });
  },
  delItem: id => remove('items', id, 'item'),
  toggleItem(id) { const i = byId('items', id); i.available = !i.available; commit(); },
  qr() {
    const url = $('#url').value.trim();
    if (!/^https?:\/\/\S+$/.test(url)) return toast('Enter a full http or https URL');
    if (!window.QRCode) return toast('QR library needs an internet connection');
    db.settings.url = url; save();
    $('#qr').innerHTML = ''; new QRCode($('#qr'), { text: url, width: 200, height: 200 });
  },
  viewInv: id => showInvoice(byId('sales', id)),
  sendInv: id => sendBill(byId('sales', id)),
  printInv: id => printHtml(invoice(byId('sales', id))),
  csv() {
    const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Invoice', 'Date', 'Customer', 'Table', 'Total', 'Payment'], ...filtered().map(s => [s.no, when(s.time), s.name, s.table, s.total.toFixed(2), s.pay])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'sales.csv'; a.click(); URL.revokeObjectURL(a.href);
  },
  removeLogo() { if (confirm('Remove the logo?')) { db.settings.logo = ''; logo.removeAttribute('src'); commit('Logo removed'); } },
  reset() { if (confirm('Delete all data and restore the sample data?')) { localStorage.removeItem(KEY); load(); bill = newBill(); commit('Demo data restored'); } }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act],[data-page]');
  if (e.target.closest('#toggle')) return $('#side').classList.toggle('open');
  if (!el) return;
  if (el.dataset.page) { page = el.dataset.page; $('#side').classList.remove('open'); render(); }
  else actions[el.dataset.act](el.dataset.id);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'search') { search = el.value; $('#items').innerHTML = itemCards(); }
  if (el.dataset.bill) {
    bill[el.dataset.bill] = ['discount', 'gstRate'].includes(el.dataset.bill) ? Number(el.value) : el.value;
    $('#totals').innerHTML = totalsHtml();
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'from') { from = el.value; render(); }
  if (el.id === 'to') { to = el.value; render(); }
  if (el.dataset.status) { byId(el.dataset.status, el.dataset.id).status = el.value; commit('Status updated'); }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'settings') return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  data.logo = (data.logo.size && await shrink(data.logo, 'image/png')) || db.settings.logo;
  data.gst = Number(data.gst);
  Object.assign(db.settings, data); bill.gstRate = data.gst; commit('Settings saved');
});
// Pick up orders placed from menu.html in another tab
window.addEventListener('storage', () => { load(); if (!['billing', 'settings'].includes(page)) render(); toast('Data updated'); });
render();

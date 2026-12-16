// Customer digital menu
let cat = 'All', cart = {}, table = '';

function lines() {
  return Object.entries(cart).map(([id, qty]) => {
    const i = db.items.find(i => i.id === id && i.available);
    return i && { id, name: i.name, price: i.price, qty };
  }).filter(Boolean);
}
function totalWithGst() { return lineTotal(lines()) * (1 + db.settings.gst / 100); }
function showItems() {
  const q = $('#q').value.toLowerCase();
  $('#items').innerHTML = db.items.filter(i => i.available && (cat === 'All' || i.cat === cat) && i.name.toLowerCase().includes(q))
    .map(i => `<div class="card">${i.img ? `<img src="${esc(i.img)}" alt="${esc(i.name)}">` : ''}<h3>${dot(i)}${esc(i.name)}</h3><p>${esc(i.desc)}</p><div class="row spread"><b>${money(i.price)}</b><button class="btn" data-add="${i.id}">Add</button></div></div>`).join('') || 'No dishes found.';
}
function showCart() {
  $('#cart').innerHTML = `<h3>Your order</h3>${lines().map(i => `<div class="row spread"><span>${esc(i.name)} × ${i.qty}</span><button type="button" class="btn alt" data-less="${i.id}">−</button></div>`).join('') || '<p>Your cart is empty.</p>'}
  <p><b>Total with GST ${money(totalWithGst())}</b></p>
  <label>Table number<select id="table" required><option value="">Select</option>${db.tables.map(t => `<option ${t.no === table ? 'selected' : ''}>${esc(t.no)}</option>`).join('')}</select></label>
  <button class="btn">${window.sendOrder ? 'Place order' : 'Place demo order'}</button>`;
}
function start() {
  const s = db.settings;
  $('#head').innerHTML = `${s.logo ? `<img src="${esc(s.logo)}" alt="Logo">` : ''}<h1>${esc(s.name)}</h1><p>${esc(s.address)}<br>Open ${esc(s.hours)}</p>`;
  $('#cats').innerHTML = ['All', ...db.categories].map(c => `<button class="btn ${c === cat ? '' : 'alt'}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  showItems(); showCart();
}
document.addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.cat) { cat = d.cat; start(); }
  if (d.add) { cart[d.add] = (cart[d.add] || 0) + 1; showCart(); toast('Added to cart'); }
  if (d.less) { if (--cart[d.less] < 1) delete cart[d.less]; showCart(); }
});
$('#q').addEventListener('input', showItems);
$('#cart').addEventListener('change', e => table = e.target.value);
$('#cart').addEventListener('submit', async e => {
  e.preventDefault();
  load();
  if (!lines().length) return toast('Add a dish first');
  if (window.sendOrder) {
    const button = e.target.querySelector('button.btn:not([type])');
    button.disabled = true;
    try { await sendOrder(table, lines()); cart = {}; showCart(); toast('Order sent to the kitchen'); }
    catch { button.disabled = false; toast('Order not sent. Please call a waiter.'); }
    return;
  }
  const order = addOrder(table, 'Dine-in', lines(), totalWithGst());
  if (!save()) return;
  cart = {}; showCart(); toast(`Order #${order.no} placed`);
});
window.addEventListener('storage', () => { load(); start(); });
start();

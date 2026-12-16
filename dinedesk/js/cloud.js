// Cloud mode: admin login, shared data and customer orders through Supabase
(() => {
  if (!CONFIG.url || !CONFIG.key) return;
  const isMenu = document.body.classList.contains('public');
  document.body.classList.add('cloud', 'locked');
  const fail = msg => { document.body.insertAdjacentHTML('afterbegin', `<p class="notice">${esc(msg)}</p>`); };
  if (!window.supabase) { document.addEventListener('DOMContentLoaded', () => fail('Cannot reach the server. Check your internet and reload.')); save = () => false; return; }
  const sb = supabase.createClient(CONFIG.url, CONFIG.key);
  const check = r => { if (r.error) throw r.error; return r.data; };
  let version = 0, pending = 0, queue = Promise.resolve(true), rid = null, userId = null;
  load = () => {};

  if (isMenu) {
    save = () => true;
    rid = new URLSearchParams(location.search).get('r');
    async function refresh() {
      const data = rid && check(await sb.rpc('get_menu', { rid }));
      if (!data) throw new Error('Menu not found. Please scan the QR code on your table.');
      db = data; start(); document.body.classList.remove('locked');
    }
    window.sendOrder = async (table_no, items) => check(await sb.from('incoming').insert({ restaurant_id: rid, table_no, items: items.map(i => ({ id: i.id, qty: i.qty })) }));
    document.addEventListener('DOMContentLoaded', () => refresh().catch(e => fail(e.message)));
    return;
  }

  const publicData = () => {
    const { name, logo, address, hours, currency, gst } = db.settings;
    return { settings: { name, logo, address, hours, currency, gst }, categories: db.categories, items: db.items.filter(i => i.available), tables: db.tables.map(t => ({ no: t.no })) };
  };
  function setLink() {
    window.menuLink = new URL('menu.html?r=' + rid, location.href).href;
    db.settings.url = window.menuLink;
  }
  async function pull() {
    const row = check(await sb.from('state').select('*').eq('restaurant_id', rid).maybeSingle());
    if (row) { db = row.data; version = row.version; setLink(); }
    return !!row;
  }
  // The version check stops one device from silently overwriting another
  async function push() {
    if (version === 0) check(await sb.from('state').insert({ restaurant_id: rid, version: 1, data: db }));
    else if (!check(await sb.from('state').update({ data: db, version: version + 1 }).eq('restaurant_id', rid).eq('version', version).select('version')).length)
      throw new Error('Data was changed on another device.');
    version++;
    check(await sb.from('public_menu').upsert({ restaurant_id: rid, data: publicData() }));
  }
  save = () => {
    pending++;
    queue = queue.then(push).then(() => true, async e => {
      await pull().catch(() => {}); render();
      alert(`Not saved online: ${e.message}\nPlease check the latest data and redo your last change.`);
      return false;
    }).finally(() => pending--);
    return true;
  };

  // Bring customer orders into the dashboard and pick up changes from other devices
  async function sync() {
    if (pending || $('#modal').open) return;
    const row = check(await sb.from('state').select('version').eq('restaurant_id', rid).maybeSingle());
    if (!row) return location.reload(); // access ended
    const changed = row.version !== version;
    if (changed) await pull();
    const rows = check(await sb.from('incoming').select('*').order('created').limit(20));
    if (pending) return;
    let added = 0;
    for (const r of rows) {
      if (db.orders.some(o => o.src === r.id) || !db.tables.some(t => t.no === r.table_no) || !Array.isArray(r.items)) continue;
      // Names and prices come from our own menu, never from the customer
      const lines = r.items.slice(0, 50).flatMap(x => {
        const i = db.items.find(i => i.id === x?.id && i.available), qty = Math.floor(x?.qty);
        return i && qty > 0 && qty <= 50 ? [{ id: i.id, name: i.name, price: i.price, qty }] : [];
      });
      if (!lines.length) continue;
      addOrder(r.table_no, 'Dine-in', lines, lineTotal(lines) * (1 + db.settings.gst / 100)).src = r.id;
      added++;
    }
    if (added) save();
    if (rows.length && await queue) check(await sb.from('incoming').delete().in('id', rows.map(r => r.id)));
    if ((changed || added) && !['billing', 'settings'].includes(page)) render();
    if (added) toast(`${added} new customer order(s)`);
  }

  // PDF bills: returns the link at once, and finishes uploading in the background
  window.uploadBill = (name, file) => {
    const bucket = sb.storage.from('b');
    const done = bucket.upload(name, file, { contentType: 'application/pdf' }).then(({ error }) => {
      if (error && !/exists|duplicate/i.test(error.message)) throw error;
    });
    return { link: bucket.getPublicUrl(name).data.publicUrl, done };
  };

  async function enter() {
    const me = check(await sb.rpc('my_restaurant'));
    if (!me) { await sb.auth.signOut(); throw new Error('No restaurant is linked to this account'); }
    if (!me.live) { await sb.auth.signOut(); throw new Error('Subscription expired or suspended. Contact your provider.'); }
    rid = me.id;
    userId = (await sb.auth.getSession()).data.session.user.id;
    if (!await pull()) {
      // First sign-in: a clean account with a starter menu to edit
      db = { ...seed(), sales: [], orders: [], reservations: [], seq: { inv: 1001, order: 101 } };
      Object.assign(db.settings, { name: me.name, address: '', phone: '' });
      setLink();
      save(); if (!await queue) throw new Error('Setup failed. Run schema.sql first.');
    }
    localStorage.removeItem(KEY);
    bill = newBill(); render();
    $('#login')?.remove(); document.body.classList.remove('locked');
    let syncing = false;
    setInterval(async () => {
      if (syncing) return;
      syncing = true;
      try { await sync(); } catch { toast('Connection problem, retrying'); }
      syncing = false;
    }, 5000);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    // Reload if this browser signs out or switches to another account
    sb.auth.onAuthStateChange((event, session) => { if (userId && session?.user.id !== userId) location.reload(); });
    document.body.insertAdjacentHTML('beforeend', '<form id="login" class="card"><h2>DineDesk sign in</h2><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><button class="btn">Sign in</button><p id="loginError" role="alert"></p></form>');
    const form = $('#login'), showError = e => $('#loginError').textContent = e.message;
    form.onsubmit = async e => {
      e.preventDefault();
      try { check(await sb.auth.signInWithPassword(Object.fromEntries(new FormData(form)))); await enter(); }
      catch (err) { showError(err); }
    };
    $('#logout').onclick = async () => { await queue; await sb.auth.signOut(); location.reload(); };
    const { data } = await sb.auth.getSession();
    if (data.session) enter().catch(showError);
  });
})();

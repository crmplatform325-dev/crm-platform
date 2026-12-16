// Platform owner portal
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const check = r => { if (r.error) throw r.error; return r.data; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
const say = text => $('#message').textContent = text;
let sb, rows = [];

const status = r => !r.active ? 'Suspended' : r.paid_until < today() ? 'Expired' : 'Active';

async function load() {
  rows = check(await sb.from('restaurants').select('*').order('paid_until'));
  const count = s => rows.filter(r => status(r) === s).length;
  $('#summary').innerHTML = ['Active', 'Expired', 'Suspended'].map(s => `<div class="card">${s}<div class="big">${count(s)}</div></div>`).join('');
  $('#list').innerHTML = `<table><tr><th>Restaurant</th><th>Login</th><th>Plan</th><th>Fee</th><th>Paid until</th><th>Status</th><th>Actions</th></tr>${rows.map(r => `<tr><td>${esc(r.name)}<br>${esc(r.phone)}</td><td>${esc(r.email)}</td><td>${esc(r.plan)}</td><td>₹${esc(r.fee)}</td><td>${r.paid_until}</td><td>${status(r)}</td><td>${[['edit', 'Edit'], ['renew', 'Renew 30 days'], ['toggle', r.active ? 'Suspend' : 'Activate'], ['remove', 'Delete']].map(([a, l]) => `<button class="btn ${a === 'remove' ? 'del' : 'alt'}" data-act="${a}" data-id="${r.id}">${l}</button>`).join(' ')}</td></tr>`).join('') || '<tr><td colspan="7">No restaurants yet.</td></tr>'}</table>`;
}
// Run a change, then refresh the list
async function run(task, done) {
  try { await task(); await load(); say(done); return true; }
  catch (e) { say(e.message); alert(e.message); return false; }
}
const server = async body => { const data = check(await sb.functions.invoke('owner', { body })); if (data.error) throw new Error(data.error); };
const update = async (id, values) => check(await sb.from('restaurants').update(values).eq('id', id));

function form(r) {
  const field = (name, label, value, type = 'text', extra = 'required') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const m = $('#modal');
  m.innerHTML = `<form><h3>${r ? 'Edit subscription' : 'Add restaurant'}</h3>
  ${field('name', 'Restaurant name', r?.name)}${r ? '' : field('email', 'Login email', '', 'email') + field('password', 'Temporary password', '', 'text', 'required minlength="8"')}
  ${field('phone', 'Phone', r?.phone, 'tel', '')}${field('plan', 'Plan', r?.plan ?? 'Monthly')}${field('fee', 'Fee (₹)', r?.fee ?? 0, 'number', 'required min="0"')}${field('paid_until', 'Paid until', r?.paid_until ?? addDays(today(), 30), 'date')}
  <button class="btn">Save</button> <button type="button" class="btn alt" onclick="this.closest('dialog').close()">Close</button></form>`;
  m.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const button = e.submitter, data = Object.fromEntries(new FormData(e.target));
    data.fee = Number(data.fee);
    button.disabled = true;
    if (await run(() => r ? update(r.id, data) : server({ action: 'create', ...data }), 'Saved')) m.close();
    button.disabled = false;
  };
  m.showModal();
}

const actions = {
  edit: r => form(r),
  renew(r) {
    const next = addDays(r.paid_until > today() ? r.paid_until : today(), 30);
    if (confirm(`Renew ${r.name} until ${next}?`)) run(() => update(r.id, { paid_until: next }), 'Renewed');
  },
  toggle(r) {
    if (confirm(`${r.active ? 'Suspend' : 'Activate'} ${r.name}?`)) run(() => update(r.id, { active: !r.active }), 'Updated');
  },
  remove(r) {
    const typed = prompt(`This permanently deletes ${r.name}, its login, menu and sales history.\nType the restaurant name to confirm.`);
    if (typed === r.name) run(() => server({ action: 'delete', id: r.id }), 'Deleted');
    else if (typed !== null) say('Name did not match. Nothing was deleted.');
  }
};

async function enter() {
  if (!check(await sb.rpc('is_owner'))) { await sb.auth.signOut(); throw new Error('This account is not the platform owner'); }
  $('#login').hidden = true; $('#panel').hidden = false; say('');
  await load();
}

if (!CONFIG.url || !CONFIG.key || !window.supabase) {
  say('Add your Supabase details in js/config.js and check your internet connection.');
  $('#login').hidden = true;
} else {
  sb = supabase.createClient(CONFIG.url, CONFIG.key);
  $('#login').onsubmit = async e => {
    e.preventDefault();
    try { check(await sb.auth.signInWithPassword(Object.fromEntries(new FormData(e.target)))); await enter(); }
    catch (err) { say(err.message); }
  };
  $('#add').onclick = () => form();
  $('#out').onclick = async () => { await sb.auth.signOut(); location.reload(); };
  $('#list').onclick = e => { const { act, id } = e.target.dataset; if (act) actions[act](rows.find(r => r.id === id)); };
  sb.auth.getSession().then(({ data }) => data.session && enter().catch(err => say(err.message)));
}

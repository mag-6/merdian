/* Meridian Motors – front end. Data comes from the ASP.NET API (AJAX with fetch). */
const $ = (s, r = document) => r.querySelector(s);
const money = n => '$' + Number(n).toLocaleString();
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- AJAX helpers ---------- */
let CARS = [], ME = null;
async function api(url, method = 'GET', data) {
  const res = await fetch('/api/' + url, { method, headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined });          // object -> JSON
  const text = await res.text(), json = text ? JSON.parse(text) : null;   // JSON -> object (never eval)
  if (!res.ok) throw new Error(json?.error || (res.status === 401 ? 'Please log in again.' : 'Something went wrong. Try again.'));
  return json;
}
async function getServices() {   // XML example
  const res = await fetch('/api/services');
  if (!res.ok) throw new Error('Could not load services.');
  const xml = new DOMParser().parseFromString(await res.text(), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('Invalid XML.');
  return [...xml.querySelectorAll('service')].map(n => ({ id: n.getAttribute('id'), name: n.querySelector('name').textContent,
    time: n.querySelector('duration').textContent, price: n.querySelector('price').textContent }));
}
const cars = () => CARS;
const user = () => ME;

/* ---------- Shared header / footer (injected so every page stays in sync) ---------- */
function layout() {
  const page = document.body.dataset.page, u = user();
  const links = [['index.html','Home','home'],['showroom.html','Showroom','showroom'],['preowned.html','Pre-Owned','preowned'],
    ['service.html','Service Centre','service'],['about.html','About','about'],['contact.html','Contact','contact']];
  const nav = links.map(([h,t,k]) => `<li><a href="${h}" class="${page===k?'active':''}">${t}</a></li>`).join('')
    + (u?.role === 'admin' ? `<li><a href="admin.html" class="${page==='admin'?'active':''}">Dashboard</a></li>` : '')
    + (u ? `<li><a href="#" id="logout">Log out (${esc(u.name.split(' ')[0])})</a></li>` : '<li><a class="btn small" href="login.html">Login / Register</a></li>');
  $('#site-header').innerHTML = `<header><div class="wrap nav"><a class="logo" href="index.html">Meridian<span>.</span></a>
    <button class="burger" aria-label="Menu" id="burger">☰</button><nav><ul id="menu">${nav}</ul></nav></div></header>`;
  $('#site-footer').innerHTML = `<footer><div class="wrap grid"><div><div class="logo">Meridian<span>.</span></div><p>New and pre-owned cars, with a service centre that keeps them running.</p></div>
    <div><b>Visit</b><p>12 Corniche Road, Alexandria<br>Sat–Thu 9:00–19:00</p></div><div><b>Call</b><p>+20 3 555 0142<br>hello@meridian.example</p></div></div></footer>`;
  $('#burger').onclick = () => $('#menu').classList.toggle('open');   // mobile menu toggle
  $('#logout')?.addEventListener('click', e => { e.preventDefault(); api('logout', 'POST').then(() => location.href = 'index.html'); });
}
/* Remember where to return after logging in */
function requireLogin() { sessionStorage.setItem('returnTo', location.pathname.split('/').pop() + location.search); }
const notice = (el, text, err) => { el.textContent = text; el.className = 'msg show' + (err ? ' err' : ''); };
const carCard = c => `<article class="car"><div class="pic">${esc(c.make)}</div><div class="body">
  <h3>${esc(c.year)} ${esc(c.make)} ${esc(c.model)}</h3><div class="tags"><span>${esc(c.body)}</span><span>${esc(c.fuel)}</span>
  <span>${c.cond==='new'?'New':Number(c.km).toLocaleString()+' km'}</span></div><div class="price">${money(c.price)}</div>
  <a class="btn small" href="car.html?id=${c.id}">View details</a></div></article>`;

/* ---------- Page: Home – featured cars ---------- */
function home() { $('#featured').innerHTML = cars().slice(0, 4).map(carCard).join(''); }

/* ---------- Page: Showroom / Pre-owned – list + search/filter ---------- */
function listing() {
  const cond = document.body.dataset.cond, pool = cars().filter(c => c.cond === cond);
  const opts = (key, label) => `<option value="">${label}</option>` + [...new Set(pool.map(c => c[key]))].map(b => `<option>${esc(b)}</option>`).join('');
  $('#f-body').innerHTML = opts('body', 'All body types');
  $('#f-fuel').innerHTML = opts('fuel', 'All fuel types');
  const draw = () => {
    const q = $('#f-q').value.toLowerCase(), b = $('#f-body').value, f = $('#f-fuel').value, max = +$('#f-max').value || Infinity;
    const out = pool.filter(c => (c.make + ' ' + c.model).toLowerCase().includes(q) && (!b || c.body === b) && (!f || c.fuel === f) && c.price <= max);
    $('#results').innerHTML = out.map(carCard).join('') || '<p class="muted">No cars match these filters. Try widening your search.</p>';
  };
  ['f-q','f-body','f-fuel','f-max'].forEach(id => $('#' + id).addEventListener('input', draw)); draw();
}

/* ---------- Page: Car details + test-drive booking (login required) ---------- */
function details() {
  const c = cars().find(x => x.id == new URLSearchParams(location.search).get('id'));
  if (!c) { $('#detail').innerHTML = '<p>Car not found. <a href="showroom.html" style="color:var(--accent)">Back to showroom</a></p>'; return; }
  $('#detail').innerHTML = `<div class="car"><div class="pic" style="aspect-ratio:16/9;font-size:4rem">${esc(c.make)}</div></div>
    <div><h1 style="font-size:clamp(2rem,5vw,3.2rem)">${esc(c.year)} ${esc(c.make)} ${esc(c.model)}</h1><div class="price" style="font-size:2rem">${money(c.price)}</div>
    <div class="specs"><div><small>Power</small>${c.hp} hp</div><div><small>Gearbox</small>${esc(c.trans)}</div><div><small>Fuel</small>${esc(c.fuel)}</div>
    <div><small>Mileage</small>${c.cond==='new'?'New':Number(c.km).toLocaleString()+' km'}</div></div>
    <div class="panel"><h3>Book a test drive</h3><br>${user() ? `<form id="td"><label>Preferred date<input type="date" name="date" required></label>
    <label>Time<select name="time"><option>10:00</option><option>13:00</option><option>16:00</option></select></label><button class="btn">Book test drive</button><p class="msg" id="m"></p></form>`
      : '<p class="muted">Please log in to book a test drive.</p><br><a class="btn" id="needlogin" href="login.html">Log in to book</a>'}</div></div>`;
  $('#needlogin')?.addEventListener('click', requireLogin);
  $('#td')?.addEventListener('submit', async e => {
    e.preventDefault(); const form = e.target, f = new FormData(form);
    try { await api('testdrive', 'POST', { carId: c.id, date: f.get('date'), time: f.get('time') });
      notice($('#m'), 'Test drive booked.'); form.reset(); } catch (x) { notice($('#m'), x.message, true); }
  });
}

/* ---------- Page: Service centre – prices, booking, status tracking ---------- */
async function service() {
  const list = await getServices();
  $('#svc-rows').innerHTML = list.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.time)}</td><td>${money(s.price)}</td></tr>`).join('');
  $('#svc-pick').innerHTML = list.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  if (!user()) { $('#svc-form').innerHTML = '<p class="muted">Please log in to book an appointment.</p><a class="btn" id="needlogin" href="login.html">Log in to book</a>'; $('#needlogin').onclick = requireLogin; }
  $('#svc-form').addEventListener('submit', async e => {
    e.preventDefault(); const form = e.target, f = new FormData(form);
    try { const r = await api('service', 'POST', { serviceId: +f.get('svc'), plate: f.get('plate'), date: f.get('date') });
      notice($('#svc-msg'), `Appointment booked. Your tracking code is ${r.code}.`); form.reset(); } catch (x) { notice($('#svc-msg'), x.message, true); }
  });
  $('#track').addEventListener('submit', async e => {
    e.preventDefault(); const code = new FormData(e.target).get('ref').trim().toUpperCase();
    try { const b = await api('track/' + encodeURIComponent(code));
      $('#track-out').innerHTML = `<p><b>${esc(b.item)}</b> on ${esc(b.date)} – <span class="badge ${b.status==='Completed'?'ok':''}">${esc(b.status)}</span></p>`;
    } catch (x) { $('#track-out').innerHTML = `<p class="msg err show">${esc(x.message)}</p>`; }
  });
}

/* ---------- Page: Contact ---------- */
function contact() { $('#cf').addEventListener('submit', async e => {
  e.preventDefault(); const form = e.target;
  try { await api('contact', 'POST', Object.fromEntries(new FormData(form))); notice($('#cm'), 'Message sent.'); form.reset(); }
  catch (x) { notice($('#cm'), x.message, true); }
}); }

/* ---------- Page: Login / Register ---------- */
function auth() {
  const tabs = document.querySelectorAll('.tabs button'), forms = { login: $('#login'), register: $('#register') };
  tabs.forEach(t => t.addEventListener('click', () => {
    tabs.forEach(x => x.classList.toggle('on', x === t));
    Object.entries(forms).forEach(([k, f]) => f.style.display = k === t.dataset.tab ? 'grid' : 'none');
  }));
  const done = u => { const back = sessionStorage.getItem('returnTo'); sessionStorage.removeItem('returnTo');
    location.href = u.role === 'admin' ? 'admin.html' : (back || 'index.html'); };
  Object.entries(forms).forEach(([action, form]) => form.addEventListener('submit', async e => {
    e.preventDefault();
    try { done(await api(action, 'POST', Object.fromEntries(new FormData(form)))); } catch (x) { notice($('#am'), x.message, true); }
  }));
}

/* ---------- Page: Admin dashboard (owner only; client-side check for demo) ---------- */
function admin() {
  if (user()?.role !== 'admin') { $('#admin').innerHTML = '<div class="wrap panel"><h2>Owner access only</h2><p class="muted">Log in with the owner account to continue.</p><br><a class="btn" href="login.html">Log in</a></div>'; return; }
  let tab = 'cars';
  const draw = async () => {
    CARS = await api('cars');
    const cs = CARS, { bookings: bs, customers: us } = await api('admin/data');
    const stats = `<div class="stats"><div class="panel"><b>${cs.length}</b>Cars listed</div><div class="panel"><b>${bs.filter(b=>b.status==='Pending').length}</b>Pending bookings</div><div class="panel"><b>${us.length}</b>Customers</div></div>`;
    const tabs = ['cars','bookings','customers'].map(t => `<button data-t="${t}" class="${t===tab?'on':''}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('');
    let body = '';
    if (tab === 'cars') body = `<form id="addcar" class="panel" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:1.5rem">
      <input name="make" placeholder="Make" required><input name="model" placeholder="Model" required><input name="year" type="number" placeholder="Year" required>
      <input name="price" type="number" placeholder="Price" required><select name="cond"><option value="new">New</option><option value="used">Pre-owned</option></select>
      <select name="body"><option>Sedan</option><option>SUV</option><option>Coupe</option><option>Wagon</option></select><button class="btn">Add car</button></form>
      <div class="tbl"><table><tr><th>Car</th><th>Type</th><th>Price</th><th></th></tr>${cs.map(c => `<tr><td>${esc(c.year)} ${esc(c.make)} ${esc(c.model)}</td><td>${c.cond==='new'?'New':'Pre-owned'}</td><td>${money(c.price)}</td><td><button class="btn ghost small" data-del="${c.id}">Remove</button></td></tr>`).join('')}</table></div>`;
    if (tab === 'bookings') body = `<div class="tbl"><table><tr><th>Customer</th><th>Type</th><th>Item</th><th>Date</th><th>Status</th></tr>${bs.map(b => `<tr><td>${esc(b.name)}</td><td>${b.type}</td><td>${esc(b.item)}${b.ref?' ('+b.ref+')':''}</td><td>${esc(b.date)}</td>
      <td><select data-bk="${b.id}">${['Pending','Confirmed','In progress','Completed','Cancelled'].map(s => `<option ${s===b.status?'selected':''}>${s}</option>`).join('')}</select></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No bookings yet.</td></tr>'}</table></div>`;
    if (tab === 'customers') body = `<div class="tbl"><table><tr><th>Name</th><th>Email</th><th>Joined</th><th>Bookings</th></tr>${us.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.joined||'-'}</td><td>${u.total}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No customers have registered yet.</td></tr>'}</table></div>`;
    $('#admin').innerHTML = `<div class="wrap"><h2>Dashboard</h2>${stats}<div class="tabs">${tabs}</div>${body}</div>`;
    document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { api('admin/cars/' + b.dataset.del, 'DELETE').then(draw); });
    document.querySelectorAll('[data-bk]').forEach(s => s.onchange = () => { api('admin/bookings/' + s.dataset.bk, 'PUT', { status: s.value }).then(draw); });
    $('#addcar')?.addEventListener('submit', e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      api('admin/cars', 'POST', { ...f, year: +f.year, price: +f.price }).then(draw); });
  };
  draw();
}

/* ---------- Boot ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  [ME, CARS] = await Promise.all([api('me'), api('cars')]);
  layout();
  ({ home, showroom: listing, preowned: listing, car: details, service, contact, login: auth, admin })[document.body.dataset.page]?.();
});

import './style.css';
import './admin.css';
import { esc, imgUrl, priceText } from './fleet.js';
import { machines as originals } from './machines.js';

const $ = (id) => document.getElementById(id);
const views = ['loading', 'login', 'products'];
const show = (id) => {
  views.forEach((v) => { $(v).hidden = v !== id; });
  $('logout').hidden = id !== 'products';
  if (id === 'login') $('password').focus();
};

async function api(path, options) {
  let res;
  try {
    res = await fetch('/api/' + path, options);
  } catch {
    throw new Error('Сервертэй холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.');
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  throw Object.assign(new Error(data?.error || 'Алдаа гарлаа. Дахин оролдоно уу.'), { status: res.status, field: data?.field });
}

// ---------- List ----------
const KINDS = { products: 'Техник', parts: 'Сэлбэг' }; // API name → label
const lists = { products: [], parts: [] };
let kind = 'products';

function render() {
  const list = lists[kind];
  const label = KINDS[kind];
  document.querySelectorAll('#kinds button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
    b.querySelector('.count').textContent = lists[b.dataset.kind].length;
  });
  $('kind-title').textContent = label;
  $('add').textContent = `${label} нэмэх`;
  $('edit-types').hidden = kind !== 'products';
  $('list').innerHTML = list.map((m) => `<li class="adm-item">
    ${m.img ? `<img src="${esc(imgUrl(m))}" alt="" loading="lazy">` : '<span class="adm-noimg"></span>'}
    <div><h2>${esc(m.name)}</h2>${m.type ? `<p class="adm-type">${esc(m.type)}</p>` : ''}</div>
    <p class="price${m.price ? '' : ' price-ask'}">${priceText(m)}</p>
    <div class="adm-btns">
      <button type="button" data-edit="${esc(m.id)}" aria-label="${esc(m.name)} засах">Засах</button>
      <button type="button" data-remove="${esc(m.id)}" aria-label="${esc(m.name)} устгах">Устгах</button>
    </div>
  </li>`).join('') || `<li class="adm-item adm-note">Одоогоор хоосон байна. «${label} нэмэх» дээр дарж эхлээрэй.</li>`;
  const gone = kind === 'products' ? originals.filter((o) => !list.some((m) => m.id === o.id)) : [];
  $('restore-row').hidden = !gone.length;
  $('restore-names').textContent = gone.map((m) => m.name).join(', ');
}

async function load() {
  try {
    const [products, parts, types] = await Promise.all([api('products?admin'), api('parts?admin'), api('types?admin')]);
    Object.assign(lists, { products, parts });
    render();
    renderTypes(types);
    show('products');
  } catch (e) {
    show('login');
    if (e.status !== 401) $('login-err').textContent = e.message;
  }
}

$('kinds').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  kind = b.dataset.kind;
  $('status').textContent = '';
  render();
});

// Session ran out while a dialog was open: back to the login form
const signedOut = (e) => {
  if (e.status !== 401) return false;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  show('login');
  $('login-err').textContent = 'Нэвтрэлтийн хугацаа дууссан. Дахин нэвтэрнэ үү.';
  return true;
};

// ---------- Login ----------
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter || e.target.querySelector('[type="submit"]');
  const password = $('password').value;
  if (!password) { $('login-err').textContent = 'Нууц үгээ оруулна уу.'; return; }
  btn.disabled = true;
  $('login-err').textContent = '';
  try {
    await api('session', { method: 'POST', body: JSON.stringify({ password }) });
    $('password').value = '';
    await load();
  } catch (err) {
    $('login-err').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});
$('logout').addEventListener('click', async () => {
  try {
    await api('session', { method: 'DELETE' });
    $('status').textContent = '';
    show('login');
  } catch (err) {
    $('status').textContent = err.message;
  }
});

// ---------- Add / edit ----------
const editor = $('editor');
const form = $('editor-form');
const saveBtn = form.querySelector('[type="submit"]');
const digits = (s) => s.replace(/[\s,.'₮]/g, '');
const group = (s) => (/^\d+$/.test(s) ? s.replace(/\B(?=(\d{3})+$)/g, ' ') : s);
const setErr = (field, msg) => {
  $('e-' + field).textContent = msg;
  form.elements[field].setAttribute('aria-invalid', String(!!msg));
};
let editing = null;
let photo = null; // Promise<Blob> while a new file is picked

function preview(url) {
  $('preview').hidden = !url;
  if (url) $('preview').src = url;
}

function openEditor(m) {
  editing = m;
  photo = null;
  form.reset();
  ['image', 'name', 'price', 'type'].forEach((f) => setErr(f, ''));
  $('editor-err').textContent = '';
  $('editor-title').textContent = m ? `${m.name} засах` : `${KINDS[kind]} нэмэх`;
  $('type-field').hidden = kind !== 'products';
  if (m) {
    form.elements.name.value = m.name;
    form.elements.price.value = m.price ? group(String(m.price)) : '';
    if (m.type) form.elements.type.value = m.type;
  }
  preview(m && imgUrl(m));
  editor.showModal();
}

// Phone photos are 5–10 MB; the site needs at most 2000px
async function toJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.naturalWidth * k);
    cv.height = Math.round(img.naturalHeight * k);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; // transparent PNG
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) throw new Error();
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

form.elements.image.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  setErr('image', '');
  photo = file ? toJpeg(file) : null;
  const mine = photo;
  try {
    const blob = await mine;
    if (photo === mine) preview(blob ? URL.createObjectURL(blob) : editing && imgUrl(editing));
  } catch {
    if (photo !== mine) return;
    photo = null;
    e.target.value = '';
    preview(editing && imgUrl(editing));
    setErr('image', 'Энэ зургийг нээж чадсангүй. JPG эсвэл PNG зураг сонгоно уу.');
  }
});
form.elements.price.addEventListener('blur', (e) => {
  e.target.value = group(digits(e.target.value));
  setErr('price', /^\d{0,12}$/.test(digits(e.target.value)) ? '' : 'Үнийг зөвхөн тоогоор бичнэ үү.');
});
['name', 'price', 'type'].forEach((f) => form.elements[f].addEventListener('input', () => setErr(f, '')));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const el = form.elements;
  const name = el.name.value.trim();
  const price = digits(el.price.value);
  setErr('image', photo || editing ? '' : 'Зургаа сонгоно уу.');
  setErr('name', name ? '' : 'Нэрээ оруулна уу.');
  setErr('price', /^\d{0,12}$/.test(price) ? '' : 'Үнийг зөвхөн тоогоор бичнэ үү.');
  setErr('type', el.type.value || kind !== 'products' ? '' : 'Төрлөө сонгоно уу.');
  const bad = form.querySelector('[aria-invalid="true"]');
  if (bad) { bad.focus(); return; }

  saveBtn.disabled = true;
  saveBtn.textContent = 'Хадгалж байна…';
  $('editor-err').textContent = '';
  try {
    const body = new FormData();
    body.set('name', name);
    body.set('price', price);
    body.set('type', el.type.value);
    if (photo) body.set('image', await photo, 'photo.jpg');
    lists[kind] = await api(editing ? `${kind}?id=${encodeURIComponent(editing.id)}` : kind, { method: editing ? 'PUT' : 'POST', body });
    render();
    $('status').textContent = `«${name}» хадгалагдлаа. Сайтад хагас минутын дотор харагдана.`;
    editor.close();
  } catch (err) {
    if (signedOut(err)) return;
    if (err.field) setErr(err.field, err.message);
    else $('editor-err').textContent = err.message;
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Хадгалах';
  }
});

// ---------- Delete ----------
let removing = null;
$('remove').addEventListener('click', async () => {
  $('remove').disabled = true;
  try {
    lists[kind] = await api(`${kind}?id=${encodeURIComponent(removing.id)}`, { method: 'DELETE' });
    render();
    $('status').textContent = `«${removing.name}» устгагдлаа.`;
    $('remover').close();
  } catch (err) {
    if (!signedOut(err)) $('remover-err').textContent = err.message;
  } finally {
    $('remove').disabled = false;
  }
});

// ---------- Types ----------
function renderTypes(types) {
  $('type').innerHTML = '<option value="">Сонгоно уу</option>' + types.map((t) => `<option>${esc(t)}</option>`).join('');
  $('type-list').innerHTML = types.map((t) => {
    const n = lists.products.filter((m) => m.type === t).length;
    return `<li><span>${esc(t)}</span>${n
      ? `<span class="adm-hint">${n} техник</span>`
      : `<button type="button" data-type="${esc(t)}" aria-label="${esc(t)} төрлийг устгах">Устгах</button>`}</li>`;
  }).join('');
}
async function changeTypes(btn, path, options) {
  btn.disabled = true;
  $('types-err').textContent = '';
  try {
    renderTypes(await api(path, options));
    return true;
  } catch (err) {
    if (!signedOut(err)) $('types-err').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
}
$('edit-types').addEventListener('click', async () => {
  $('types-err').textContent = '';
  $('type-form').reset();
  $('types').showModal();
  // product counts may have changed since the page loaded
  await changeTypes($('edit-types'), 'types?admin');
});
$('type-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('type-name').value.trim();
  if (!name) { $('types-err').textContent = 'Төрлийн нэрээ оруулна уу.'; return; }
  const ok = await changeTypes(e.target.querySelector('button'), 'types', { method: 'POST', body: JSON.stringify({ name }) });
  if (ok) e.target.reset();
  $('type-name').focus();
});
$('type-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  await changeTypes(btn, 'types?name=' + encodeURIComponent(btn.dataset.type), { method: 'DELETE' });
  $('type-name').focus();
});

$('restore').addEventListener('click', async () => {
  $('restore').disabled = true;
  try {
    await api('products?restore', { method: 'POST' });
    await load();
    $('status').textContent = 'Анхны техникүүдийг буцааж нэмлээ. Сайтад хагас минутын дотор харагдана.';
  } catch (err) {
    if (!signedOut(err)) $('status').textContent = err.message;
  } finally {
    $('restore').disabled = false;
  }
});

$('add').addEventListener('click', () => openEditor(null));
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const m = lists[kind].find((x) => x.id === (b.dataset.edit || b.dataset.remove));
  if (b.dataset.edit) { openEditor(m); return; }
  removing = m;
  $('remover-title').textContent = `«${m.name}» устгах уу?`;
  $('remover-err').textContent = '';
  $('remover').showModal();
});
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

load();

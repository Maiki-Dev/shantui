import { machines as builtInMachines, services, types as builtInTypes } from './machines.js';

let machines = builtInMachines;
let types = builtInTypes;
let parts = [];

const ROUTE = '#/tehnik/';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// photos uploaded in /admin are full paths, the original ones are file names in public/images
export const imgUrl = (m) => (!m.img ? null : m.img.startsWith('/') ? m.img : import.meta.env.BASE_URL + 'images/' + m.img);
export const priceText = (m) => (m.price ? String(m.price).replace(/\B(?=(\d{3})+$)/g, '\u202f') + '\u00a0₮' : 'Үнэ лавлана уу');
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
// form <select> uses the short name for parts
const serviceValue = (t) => (t === 'Жинхэнэ сэлбэг' ? 'Сэлбэг' : t);

function photo(m, cls) {
  const url = imgUrl(m);
  return url
    ? `<img class="${cls}" src="${esc(url)}" alt="${esc(m.name)}, ${esc(m.type.toLowerCase())}" loading="lazy" decoding="async">`
    : `<div class="${cls} ph-empty">${esc(m.name)} зураг</div>`;
}

// A spec still written as "[unit]" has no value yet: show "Лавлана уу" instead of the brackets.
const specValue = (v) => (/^\[.*\]$/.test(v) ? '<span class="tbd">Лавлана уу</span>' : esc(v));

function card(m) {
  return `<a class="card${m.feat ? ' feat' : ''}" href="${ROUTE}${m.id}" data-type="${esc(m.type)}">
    <div class="ph-wrap">${photo(m, 'ph' + (m.feat ? ' ph-wide' : ''))}${m.model ? '<span class="badge">3D загвартай</span>' : ''}</div>
    <div class="card-body">
      <div><h3>${esc(m.name)}</h3><p class="card-type">${esc(m.type)}</p></div>
      ${m.tag ? `<p class="card-spec">${esc(sentence(m.tag))}</p>` : ''}
    </div>
    <p class="price${m.price ? '' : ' price-ask'}">${priceText(m)}</p>
  </a>`;
}

function partCard(p) {
  return `<article class="part">
    <div class="ph-wrap"><img class="ph" src="${esc(imgUrl(p))}" alt="${esc(p.name)}" loading="lazy" decoding="async"></div>
    <h3>${esc(p.name)}</h3>
    <p class="price${p.price ? '' : ' price-ask'}">${priceText(p)}</p>
    <a class="link" href="#contact" data-quote-link data-service="Сэлбэг" data-part="${esc(p.name)}" aria-label="${esc(p.name)} захиалах">Захиалах</a>
  </article>`;
}

function detail(m) {
  const i = machines.indexOf(m);
  const prev = machines[(i - 1 + machines.length) % machines.length];
  const next = machines[(i + 1) % machines.length];
  return `
  <nav class="wrap crumbs" aria-label="Байршил">
    <ol><li><a href="#top">Нүүр</a></li><li><a href="#fleet">Техникийн парк</a></li><li aria-current="page">${esc(m.name)}</li></ol>
  </nav>
  <header class="wrap d-head">
    <div>
      <h1 class="d-title" tabindex="-1">${esc(m.name)}</h1>
      <p class="d-type">${esc(m.type)}${m.tag ? `, <strong>${esc(sentence(m.tag))}</strong>` : ''}</p>
      <p class="price d-price${m.price ? '' : ' price-ask'}">${priceText(m)}</p>
    </div>
    <div class="d-btns">
      <button type="button" class="btn btn-primary" data-quote="Худалдаа">Үнийн санал авах</button>
    </div>
  </header>
  <figure class="wrap d-fig" data-mode="${m.model ? '3d' : 'photo'}">
    ${m.model ? `<div class="d-switch" role="group" aria-label="Харагдац сонгох">
      <button type="button" data-mode-btn="3d" aria-pressed="true">3D загвар</button>
      <button type="button" data-mode-btn="photo" aria-pressed="false">Зураг</button>
    </div>
    <div class="d-3d"><canvas role="img" aria-label="${esc(m.name)}-ийн 3D загвар. Чирж эргүүлж болно."></canvas><span class="d-3d-hint">Чирж эргүүлнэ</span><span class="d-3d-load">Ачаалж байна…</span></div>` : ''}
    <div class="d-img-wrap">${photo(m, 'd-img')}</div>
    ${m.credit ? `<figcaption>Жишээ зураг: <a href="${esc(m.credit.url)}" target="_blank" rel="noopener">${esc(m.credit.author)}</a>, ${esc(m.credit.license)}, Wikimedia Commons</figcaption>` : ''}
  </figure>
  ${m.summary ? `<section class="wrap d-body" aria-label="Тайлбар ба үзүүлэлт">
    <div>
      <p class="d-summary">${esc(m.summary)}</p>
      <h2 class="d-sub">Хаана ашиглах вэ</h2>
      <ul class="d-uses">${m.uses.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>
    </div>
    <div>
      <h2 class="d-specs-h">Үзүүлэлт</h2>
      <dl class="d-specs">${m.specs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${specValue(v)}</dd></div>`).join('')}</dl>
    </div>
  </section>` : ''}
  <section class="wrap d-services">
    <h2>${esc(m.name)}-тэй холбоотой үйлчилгээ</h2>
    <div class="d-svc-grid">
      ${services.map(([t, d]) => `<button type="button" class="d-svc" data-quote="${esc(serviceValue(t))}"><strong>${esc(t)}</strong><span>${esc(d)}</span></button>`).join('')}
    </div>
  </section>
  <nav class="d-nav" aria-label="Бусад техник">
    <a href="${ROUTE}${prev.id}" class="d-nav-link"><span>Өмнөх техник</span><strong>${esc(prev.name)}</strong><span>${esc(prev.type)}</span></a>
    <a href="${ROUTE}${next.id}" class="d-nav-link d-next"><span>Дараагийн техник</span><strong>${esc(next.name)}</strong><span>${esc(next.type)}</span></a>
  </nav>`;
}

// A list saved in /admin; if the server can't answer, the one built into the site
async function load(name, builtIn) {
  try {
    const res = await fetch('/api/' + name, { signal: AbortSignal.timeout(6000) });
    return res.ok ? await res.json() : builtIn;
  } catch {
    return builtIn;
  }
}

export async function initFleet() {
  const grid = document.getElementById('fleet-grid');
  const view = document.getElementById('detail');
  const home = document.querySelectorAll('[data-home]');
  const form = document.getElementById('quote-form');
  const contact = document.getElementById('contact');

  // Opened straight on a machine page: don't flash the home page while the list loads
  if (location.hash.startsWith(ROUTE)) home.forEach((el) => { el.hidden = true; });
  [machines, types, parts] = await Promise.all([load('products', builtInMachines), load('types', builtInTypes), load('parts', [])]);
  form.elements.machine.innerHTML = types.map((t) => `<option>${esc(t)}</option>`).join('');

  grid.innerHTML = machines.map(card).join('') || '<p>Одоогоор техник бүртгэгдээгүй байна.</p>';
  document.querySelector('.plate').hidden = !machines.some((m) => m.id === 'tl-855');
  document.getElementById('parts-grid').innerHTML = parts.map(partCard).join('');
  document.getElementById('nav-parts').hidden = !parts.length;
  if (!parts.length) document.getElementById('parts').remove();
  const ftr = document.getElementById('ftr-fleet');
  if (ftr) ftr.innerHTML = machines.map((m) => `<li><a href="${ROUTE}${m.id}">${esc(m.name)}, ${esc(m.type.toLowerCase())}</a></li>`).join('');

  // Filter tabs: one per type that has machines, with how many it holds
  const tabs = document.getElementById('tabs');
  const tab = (type, label, n) => `<button type="button" data-type="${esc(type)}" aria-pressed="${!type}">${esc(label)}<span class="count">${n}</span></button>`;
  tabs.innerHTML = tab('', 'Бүгд', machines.length) + types
    .map((t) => [t, machines.filter((m) => m.type === t).length])
    .filter(([, n]) => n).map(([t, n]) => tab(t, t, n)).join('');
  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const { type } = btn.dataset;
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    grid.querySelectorAll('.card').forEach((c) => { c.hidden = !!type && c.dataset.type !== type; });
  });

  const current = () => machines.find((x) => ROUTE + x.id === location.hash);
  const goToForm = (service) => {
    const m = current();
    if (m) form.elements.machine.value = m.type;
    if (service) form.elements.service.value = service;
    contact.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setTimeout(() => { if (!form.hidden) form.elements.name.focus({ preventScroll: true }); }, 600);
  };

  // Quote buttons inside the detail view
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quote]');
    if (b) goToForm(b.dataset.quote);
  });
  // Header/footer quote links: on a machine page, stay on it and scroll to the form
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-quote-link], a[href="#contact"]');
    if (!a || view.hidden) return;
    e.preventDefault();
    goToForm(a.dataset.service);
  });

  // 3D / photo switch
  let disposeViewer = null;
  const stopViewer = () => { if (disposeViewer) { disposeViewer(); disposeViewer = null; } };
  const startViewer = (m) => {
    const fig = view.querySelector('.d-fig');
    const cv = fig && fig.querySelector('.d-3d canvas');
    if (!cv) return;
    import('./scene.js').then(({ initViewer }) => {
      if (!cv.isConnected) return;
      disposeViewer = initViewer(cv, m.model, () => fig.classList.add('ready'));
    });
  };
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode-btn]');
    if (!b) return;
    const fig = b.closest('.d-fig');
    fig.dataset.mode = b.dataset.modeBtn;
    fig.querySelectorAll('[data-mode-btn]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  });

  let lastHome = 0;
  const route = () => {
    const h = location.hash;
    const m = h.startsWith(ROUTE) && current();
    if (m) {
      if (view.hidden) lastHome = window.scrollY;
      stopViewer();
      home.forEach((el) => { el.hidden = true; });
      view.innerHTML = detail(m);
      view.hidden = false;
      document.title = `${m.name} — ${m.type} · Жиндишин`;
      window.scrollTo(0, 0);
      view.querySelector('.d-title').focus({ preventScroll: true });
      form.elements.machine.value = m.type;
      if (m.model) startViewer(m);
      return;
    }
    const wasDetail = !view.hidden;
    stopViewer();
    view.hidden = true;
    view.innerHTML = '';
    home.forEach((el) => { el.hidden = false; });
    document.title = 'Жиндишин — Хүнд машин механизм';
    const target = h && h.length > 1 && !h.startsWith('#/') && document.getElementById(h.slice(1));
    if (target) target.scrollIntoView();
    else if (wasDetail) window.scrollTo(0, lastHome);
  };
  window.addEventListener('hashchange', route);
  route();
}

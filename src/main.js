import './style.css';
import { initFleet } from './fleet.js';
import { fillSite } from './site.js';

document.documentElement.classList.add('js');
fillSite();
initFleet();

const $ = (s, r = document) => r.querySelector(s);

// ---------- Mobile menu ----------
const nav = $('#nav');
const menuBtn = $('#menu-btn');
const setMenu = (open) => {
  nav.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.querySelector('.menu-label').textContent = open ? 'Хаах' : 'Цэс';
};
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
});
document.addEventListener('click', (e) => {
  if (nav.classList.contains('open') && !e.target.closest('#hdr')) setMenu(false);
});

// ---------- Highlight the section in view ----------
const links = [...nav.querySelectorAll('a')];
const spy = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + en.target.id)));
  });
}, { rootMargin: '-45% 0px -50% 0px' });
['fleet', 'parts', 'services', 'company', 'contact'].forEach((id) => spy.observe(document.getElementById(id)));

// ---------- Quote links: preselect the service in the form ----------
const form = $('#quote-form');
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-quote-link]');
  if (a && a.dataset.service) form.elements.service.value = a.dataset.service;
  // ordering a part: put its name in the note, keeping what is already there
  const line = a && a.dataset.part && 'Сэлбэг: ' + a.dataset.part;
  const { note } = form.elements;
  if (line && !note.value.split('\n').includes(line)) note.value = [note.value.trim(), line].filter(Boolean).join('\n');
});

// ---------- Quote form ----------
const sent = $('#sent');
const rules = {
  name: (v) => (v.trim() ? '' : 'Нэрээ оруулна уу.'),
  phone: (v) => (v.replace(/\D/g, '').length >= 8 ? '' : 'Утасны дугаар 8 оронтой байх ёстой.'),
};
const check = (field) => {
  const msg = rules[field.name](field.value);
  field.setAttribute('aria-invalid', String(!!msg));
  $('#e-' + field.name).textContent = msg;
  return !msg;
};
Object.keys(rules).forEach((n) => {
  const f = form.elements[n];
  // validate when leaving a field; clear the error as soon as it is fixed
  f.addEventListener('blur', () => { if (f.value) check(f); });
  f.addEventListener('input', () => { if (f.getAttribute('aria-invalid') === 'true') check(f); });
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const bad = Object.keys(rules).map((n) => form.elements[n]).filter((f) => !check(f));
  if (bad.length) { bad[0].focus(); return; }
  // TODO: энд серверт илгээх (fetch) кодоо холбоно.
  const el = form.elements;
  $('#sent-text').textContent = `${el.name.value.trim()}, таны хүсэлтийг хүлээн авлаа (${el.machine.value}, ${el.service.value}). Бид 24 цагийн дотор ${el.phone.value.trim()} дугаарт залгана.`;
  form.hidden = true;
  sent.hidden = false;
  sent.focus();
});
$('#sent-again').addEventListener('click', () => {
  form.reset();
  form.querySelectorAll('[aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
  sent.hidden = true;
  form.hidden = false;
  form.elements.name.focus();
});

import('./scene.js').then((m) => m.initScene(document.getElementById('scene')));

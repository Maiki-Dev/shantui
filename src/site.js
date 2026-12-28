// Компанийн холбоо барих мэдээлэл — энд нэг удаа бөглөхөд сайт даяар (header, холбоо барих хэсэг, footer) шинэчлэгдэнэ.
export const site = {
  phone: '8088-1994',
  email: 'smdn@shantuimongolia.mn',
  address: 'Shantui Mongolia, 22-ын товчоо, Улаанбаатар',
  hours: 'Даваа–Баасан, 09:00–18:00',
};

export function fillSite() {
  const tel = site.phone.replace(/[^\d+]/g, '');
  document.querySelectorAll('[data-site]').forEach((el) => {
    const key = el.dataset.site;
    el.textContent = site[key];
    if (key === 'phone' && el.tagName === 'A' && tel) el.href = 'tel:' + tel;
    if (key === 'phone' && tel) document.querySelectorAll('[data-site-tel]').forEach((a) => { a.href = 'tel:' + tel; });
    if (key === 'email' && el.tagName === 'A' && site.email.includes('@')) el.href = 'mailto:' + site.email;
  });
}

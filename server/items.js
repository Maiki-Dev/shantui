import { randomUUID } from 'node:crypto';
import { requireAdmin } from './auth.js';
import { HttpError, json } from './http.js';
import { getList } from './list.js';
import { store } from './store.js';

const IMG = '/api/image?name=';
const MAX_IMAGE = 4 * 1024 * 1024;

async function readForm(request, readTypes) {
  const form = await request.formData().catch(() => { throw new HttpError(400, 'Мэдээлэл дутуу ирлээ. Дахин оролдоно уу.'); });
  const text = (k) => String(form.get(k) ?? '').trim();

  const name = text('name');
  if (!name) throw new HttpError(400, 'Нэрээ оруулна уу.', 'name');
  if (name.length > 60) throw new HttpError(400, 'Нэр 60 тэмдэгтээс урт байна.', 'name');

  const type = readTypes && text('type');
  if (readTypes && !(await readTypes()).includes(type)) throw new HttpError(400, 'Төрлөө сонгоно уу.', 'type');

  const digits = text('price').replace(/\s/g, '');
  if (!/^\d{0,12}$/.test(digits)) throw new HttpError(400, 'Үнийг зөвхөн тоогоор бичнэ үү.', 'price');
  const price = Number(digits) || null;

  let image = null;
  const file = form.get('image');
  if (file && typeof file !== 'string' && file.size) {
    if (file.size > MAX_IMAGE) throw new HttpError(413, 'Зураг хэт том байна.', 'image');
    image = Buffer.from(await file.arrayBuffer());
    // the admin page always converts to JPEG before sending
    if (image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff) throw new HttpError(400, 'Зураг JPEG биш байна.', 'image');
  }
  return { fields: { name, price, ...(type && { type }) }, image };
}

async function saveImage(bytes) {
  const name = `${randomUUID()}.jpg`;
  await store().writeImage(name, bytes);
  return IMG + name;
}

// Only uploaded photos live in the store; the original ones ship with the site
async function dropImage(img) {
  if (!img?.startsWith(IMG)) return;
  await store().deleteImage(img.slice(IMG.length)).catch((e) => console.error('old image not deleted', e));
}

// Ids go in the page address, so they stay plain ASCII even for Cyrillic names
function newId(name, list) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = slug || `t-${randomUUID().slice(0, 8)}`;
  return list.some((m) => m.id === id) ? `${id}-${randomUUID().slice(0, 4)}` : id;
}

const find = (list, id) => {
  const i = list.findIndex((m) => m.id === id);
  if (i < 0) throw new HttpError(404, 'Энэ бүтээгдэхүүн устсан байна. Хуудсаа дахин ачаална уу.');
  return i;
};

// Handlers for one list of things with a photo, name and price. readTypes: only if each also needs a type.
export const itemHandlers = ({ read, update, readTypes }) => ({
  GET: getList(read),

  async POST(request) {
    requireAdmin(request);
    const { fields, image } = await readForm(request, readTypes);
    if (!image) throw new HttpError(400, 'Зургаа сонгоно уу.', 'image');
    const img = await saveImage(image);
    try {
      return json(await update((list) => [...list, { id: newId(fields.name, list), ...fields, img }]));
    } catch (e) {
      await dropImage(img);
      throw e;
    }
  },

  async PUT(request, params) {
    requireAdmin(request);
    const { fields, image } = await readForm(request, readTypes);
    const img = image && (await saveImage(image));
    let old;
    try {
      const next = await update((list) => {
        const i = find(list, params.get('id'));
        old = list[i].img;
        list[i] = { ...list[i], ...fields };
        if (img) {
          list[i].img = img;
          delete list[i].credit; // the credit belonged to the replaced photo
        }
        return list;
      });
      if (img) await dropImage(old);
      return json(next);
    } catch (e) {
      if (img) await dropImage(img);
      throw e;
    }
  },

  async DELETE(request, params) {
    requireAdmin(request);
    let old;
    const next = await update((list) => {
      [old] = list.splice(find(list, params.get('id')), 1);
      return list;
    });
    await dropImage(old.img);
    return json(next);
  },
});

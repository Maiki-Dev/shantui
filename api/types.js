import { requireAdmin } from '../server/auth.js';
import { HttpError, json, routes } from '../server/http.js';
import { getList } from '../server/list.js';
import { readProducts, readTypes, updateTypes } from '../server/store.js';

export default routes({
  GET: getList(readTypes),

  async POST(request) {
    requireAdmin(request);
    const body = await request.json().catch(() => null);
    const name = String(body?.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name) throw new HttpError(400, 'Төрлийн нэрээ оруулна уу.');
    if (name.length > 40) throw new HttpError(400, 'Төрлийн нэр 40 тэмдэгтээс урт байна.');
    return json(await updateTypes((list) => {
      if (list.some((t) => t.toLowerCase() === name.toLowerCase())) throw new HttpError(400, `«${name}» төрөл аль хэдийн байна.`);
      return [...list, name];
    }));
  },

  async DELETE(request, params) {
    requireAdmin(request);
    const name = params.get('name');
    const used = (await readProducts()).filter((m) => m.type === name).length;
    if (used) throw new HttpError(409, `«${name}» төрөлд ${used} техник байна. Эхлээд тэдгээрийн төрлийг солино уу.`);
    return json(await updateTypes((list) => list.filter((t) => t !== name)));
  },
});

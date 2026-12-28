import { requireAdmin } from '../server/auth.js';
import { json, routes } from '../server/http.js';
import { itemHandlers } from '../server/items.js';
import { readProducts, readTypes, updateProducts, updateTypes } from '../server/store.js';
import { machines as originals } from '../src/machines.js';

const items = itemHandlers({ read: readProducts, update: updateProducts, readTypes });

export default routes({
  ...items,
  async POST(request, params) {
    if (!params.has('restore')) return items.POST(request);
    requireAdmin(request);
    // Put deleted original machines back, leaving everything else as it is
    const next = await updateProducts((list) => [...list, ...originals.filter((o) => !list.some((m) => m.id === o.id))]);
    await updateTypes((list) => [...new Set([...list, ...next.map((m) => m.type)])]); // their types may be deleted too
    return json(next);
  },
});

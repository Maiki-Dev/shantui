import { routes } from '../server/http.js';
import { itemHandlers } from '../server/items.js';
import { readParts, updateParts } from '../server/store.js';

export default routes(itemHandlers({ read: readParts, update: updateParts }));

// Бүтээгдэхүүний жагсаалт ба зургийн хадгалалт.
// Vercel дээр: private Blob store. Локал хөгжүүлэлтэд: LOCAL_STORE хавтас (зөвхөн vite.config.js-ийн dev server тохируулна).
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BlobNotFoundError, BlobPreconditionFailedError, del, get, head, put } from '@vercel/blob';
import { machines as seed } from '../src/machines.js';
import { HttpError } from './http.js';

const LIST = 'products.json';
const imagePath = (name) => `images/${name}`;
class Conflict extends Error {}

const blobStore = {
  async readList() {
    let etag;
    try {
      ({ etag } = await head(LIST));
    } catch (e) {
      if (e instanceof BlobNotFoundError) return { list: null, version: null };
      throw e;
    }
    // etag is read before the content, so a write in between makes our own write fail and retry
    const res = await get(LIST, { access: 'private', useCache: false });
    if (!res) throw new Conflict();
    return { list: await new Response(res.stream).json(), version: etag };
  },
  async writeList(list, version) {
    try {
      await put(LIST, JSON.stringify(list), {
        access: 'private',
        contentType: 'application/json',
        ...(version ? { allowOverwrite: true, ifMatch: version } : {}),
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) throw new Conflict();
      throw e;
    }
  },
  async readImage(name) {
    const res = await get(imagePath(name), { access: 'private' });
    return res && res.stream;
  },
  writeImage: (name, bytes) => put(imagePath(name), bytes, { access: 'private', contentType: 'image/jpeg' }),
  deleteImage: (name) => del(imagePath(name)),
};

const localStore = (dir) => {
  const file = (p) => join(dir, p);
  const read = (p) => readFile(file(p)).catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
  const hash = (buf) => buf && createHash('sha1').update(buf).digest('hex');
  return {
    async readList() {
      const buf = await read(LIST);
      return { list: buf && JSON.parse(buf), version: hash(buf) };
    },
    async writeList(list, version) {
      if (hash(await read(LIST)) !== version) throw new Conflict();
      await mkdir(dir, { recursive: true });
      await writeFile(file(LIST + '.tmp'), JSON.stringify(list, null, 2));
      await rename(file(LIST + '.tmp'), file(LIST));
    },
    readImage: (name) => read(imagePath(name)),
    async writeImage(name, bytes) {
      await mkdir(file('images'), { recursive: true });
      await writeFile(file(imagePath(name)), bytes);
    },
    deleteImage: (name) => rm(file(imagePath(name)), { force: true }),
  };
};

export function store() {
  if (process.env.LOCAL_STORE) return localStore(process.env.LOCAL_STORE);
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return blobStore;
  throw new HttpError(503, 'Хадгалах сан (Vercel Blob) холбогдоогүй байна.');
}

// Nothing saved yet: start from the machines that ship with the site
export async function readProducts() {
  return (await store().readList()).list ?? seed;
}

// Read, change, write; if someone else saved in between, redo it on their version
export async function updateProducts(change) {
  const s = store();
  for (let i = 0; i < 5; i++) {
    try {
      const { list, version } = await s.readList();
      const next = change(structuredClone(list ?? seed));
      await s.writeList(next, version);
      return next;
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
    }
  }
  throw new HttpError(409, 'Өөр хүн зэрэг хадгалж байна. Дахин оролдоно уу.');
}

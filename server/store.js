// Техник, сэлбэг, төрлийн жагсаалт ба зургийн хадгалалт.
// Vercel дээр: private Blob store. Локал хөгжүүлэлтэд: LOCAL_STORE хавтас (зөвхөн vite.config.js-ийн dev server тохируулна).
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BlobNotFoundError, BlobPreconditionFailedError, del, get, head, put } from '@vercel/blob';
import { machines, types } from '../src/machines.js';
import { HttpError } from './http.js';

// file → what it holds until something is saved in the admin
const PRODUCTS = ['products.json', machines];
const PARTS = ['parts.json', []];
const TYPES = ['types.json', types];
const imagePath = (name) => `images/${name}`;
class Conflict extends Error {}

const blobStore = {
  async readList(file) {
    let etag;
    try {
      ({ etag } = await head(file));
    } catch (e) {
      if (e instanceof BlobNotFoundError) return { list: null, version: null };
      throw e;
    }
    // etag is read before the content, so a write in between makes our own write fail and retry
    const res = await get(file, { access: 'private', useCache: false });
    if (!res) throw new Conflict();
    return { list: await new Response(res.stream).json(), version: etag };
  },
  async writeList(file, list, version) {
    try {
      await put(file, JSON.stringify(list), {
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
  const path = (p) => join(dir, p);
  const read = (p) => readFile(path(p)).catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
  const hash = (buf) => buf && createHash('sha1').update(buf).digest('hex');
  return {
    async readList(file) {
      const buf = await read(file);
      return { list: buf && JSON.parse(buf), version: hash(buf) };
    },
    async writeList(file, list, version) {
      if (hash(await read(file)) !== version) throw new Conflict();
      await mkdir(dir, { recursive: true });
      await writeFile(path(file + '.tmp'), JSON.stringify(list, null, 2));
      await rename(path(file + '.tmp'), path(file));
    },
    readImage: (name) => read(imagePath(name)),
    async writeImage(name, bytes) {
      await mkdir(path('images'), { recursive: true });
      await writeFile(path(imagePath(name)), bytes);
    },
    deleteImage: (name) => rm(path(imagePath(name)), { force: true }),
  };
};

export function store() {
  if (process.env.LOCAL_STORE) return localStore(process.env.LOCAL_STORE);
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return blobStore;
  throw new HttpError(503, 'Хадгалах сан (Vercel Blob) холбогдоогүй байна.');
}

const read = async ([file, initial]) => (await store().readList(file)).list ?? initial;

// Read, change, write; if someone else saved in between, redo it on their version
async function update([file, initial], change) {
  const s = store();
  for (let i = 0; i < 5; i++) {
    try {
      const { list, version } = await s.readList(file);
      const next = change(structuredClone(list ?? initial));
      await s.writeList(file, next, version);
      return next;
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
    }
  }
  throw new HttpError(409, 'Өөр хүн зэрэг хадгалж байна. Дахин оролдоно уу.');
}

export const readProducts = () => read(PRODUCTS);
export const updateProducts = (change) => update(PRODUCTS, change);
export const readParts = () => read(PARTS);
export const updateParts = (change) => update(PARTS, change);
export const readTypes = () => read(TYPES);
export const updateTypes = (change) => update(TYPES, change);

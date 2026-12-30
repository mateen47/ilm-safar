import type { Manifest, Pack } from './types';

/**
 * Content is plain JSON so it can be updated without shipping a new app.
 * Order of sources: remote URL (if the user or build set one) -> bundled files.
 * Whatever loads is cached in localStorage so the game also works offline.
 */
const CACHE_KEY = 'ilm.content.v1';
const SOURCE_KEY = 'ilm.contentSource';

export const DEFAULT_REMOTE: string = (import.meta.env.VITE_CONTENT_URL as string | undefined) ?? '';

export function getSource(): string {
  return localStorage.getItem(SOURCE_KEY) ?? DEFAULT_REMOTE;
}
export function setSource(url: string) {
  localStorage.setItem(SOURCE_KEY, url.trim());
}

export interface LoadedContent {
  manifest: Manifest;
  packs: Map<string, Pack>;
  origin: 'remote' | 'bundled' | 'cache';
}

function validPack(p: Pack): boolean {
  return (
    !!p && typeof p.id === 'string' && Array.isArray(p.questions) &&
    p.questions.every(
      (q) => q.id && q.q && Array.isArray(q.options) && q.options.length >= 2 &&
        q.options.length <= 4 && q.answer >= 0 && q.answer < q.options.length && q.explain,
    )
  );
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json() as Promise<T>;
}

async function loadFrom(base: string): Promise<{ manifest: Manifest; packs: Map<string, Pack> }> {
  const root = base.endsWith('/') ? base : base + '/';
  const manifest = await fetchJson<Manifest>(root + 'manifest.json');
  const packs = new Map<string, Pack>();
  await Promise.all(
    manifest.packs.map(async (ref) => {
      const p = await fetchJson<Pack>(root + ref.file);
      if (validPack(p)) packs.set(p.id, p);
      else console.warn('Skipping invalid pack', ref.id);
    }),
  );
  return { manifest, packs };
}

function readCache(): { manifest: Manifest; packs: Map<string, Pack> } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as { manifest: Manifest; packs: Pack[] };
    return { manifest: d.manifest, packs: new Map(d.packs.map((p) => [p.id, p])) };
  } catch {
    return null;
  }
}

function writeCache(c: { manifest: Manifest; packs: Map<string, Pack> }) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ manifest: c.manifest, packs: [...c.packs.values()] }));
  } catch { /* storage full: fine, we just don't cache */ }
}

export async function loadContent(): Promise<LoadedContent> {
  const cached = readCache();
  const remote = getSource();
  if (remote) {
    try {
      const r = await loadFrom(remote);
      if (!cached || r.manifest.version >= cached.manifest.version) {
        writeCache(r);
        return { ...r, origin: 'remote' };
      }
    } catch (e) {
      console.warn('Remote content unavailable, falling back', e);
    }
  }
  try {
    const b = await loadFrom('./content/');
    if (cached && cached.manifest.version > b.manifest.version) return { ...cached, origin: 'cache' };
    writeCache(b);
    return { ...b, origin: 'bundled' };
  } catch (e) {
    if (cached) return { ...cached, origin: 'cache' };
    throw e;
  }
}

/// <reference lib="webworker" />
import { build, files, version } from '$service-worker';
import {forestCacheName} from './lib/garden/asset-version';

const worker = self as unknown as ServiceWorkerGlobalScope;
const scope = worker.registration.scope;
const prefix = 'eatpattern-shell:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + version;
const routes = ['', 'calendar/', 'insights/', 'challenges/', 'settings/', 'garden/', 'help/'];
const pages = new Map(routes.flatMap((route) => {
  const target = new URL(route, scope);
  return [[target.pathname, target.href], [target.pathname.replace(/\/$/, '') || '/', target.href]];
}));
const staticAssets = new Set([...build, ...files].filter((path) => !path.includes('/garden/') && !path.startsWith('garden/') && !path.split('/').at(-1)?.startsWith('.'))
  .map((path) => new URL(path, scope).href));
const immutablePath = new URL('_app/immutable/', scope).pathname;

worker.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      await cache.addAll([...new Set([...pages.values(), ...staticAssets])].map((url) => new Request(url, { cache: 'reload' })));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

worker.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const older = (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== cacheName);
    // Keep the immediately preceding shell available to tabs that still use its hashed assets.
    await Promise.all(older.slice(0, -1).map((name) => caches.delete(name)));
  })());
});

worker.addEventListener('message', (event) => {
  if (event.data === 'eatpattern:activate-update') event.waitUntil(worker.skipWaiting());
  if (event.data === 'eatpattern:identify') event.ports[0]?.postMessage('eatpattern-shell');
});

worker.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== new URL(scope).origin) return;
  if(url.pathname.startsWith(new URL('garden/',scope).pathname)&&url.pathname.endsWith('.webp')){event.respondWith((async()=>{const cache=await caches.open(forestCacheName(new URL(scope).pathname));return (await cache.match(request))??fetch(request);})());return;}
  if (request.mode === 'navigate') {
    const page = pages.get(url.pathname);
    if (!page) return;
    event.respondWith((async () => (await (await caches.open(cacheName)).match(page)) ?? fetch(page))());
  } else if (staticAssets.has(url.href) || url.pathname.startsWith(immutablePath)) {
    event.respondWith((async () => {
      const current = await (await caches.open(cacheName)).match(request);
      if (current) return current;
      if (url.pathname.startsWith(immutablePath)) {
        for (const name of (await caches.keys()).filter((entry) => entry.startsWith(prefix) && entry !== cacheName)) {
          const previous = await (await caches.open(name)).match(request);
          if (previous) return previous;
        }
      }
      return fetch(request);
    })());
  }
});

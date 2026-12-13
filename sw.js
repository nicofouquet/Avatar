// Service worker d'Avatar : réseau d'abord, cache en secours (l'appli s'ouvre hors ligne).
// Reçoit aussi les partages Android (share_target du manifeste) : voir recevoirPartage.
importScripts('partage-commun.js');
const CACHE = 'avatar-v14';
// Lecteur de PDF (pdf.js, dossier vendor/pdfjs) : hors précache (installation légère), mis en cache à la première utilisation.
// Cache à part (son nom ne commence pas par « avatar- » : il survit aux changements de version de l'appli). L'ancien cache externe (pdfjs-6.5.438) est supprimé à l'activation.
const CACHE_PDFJS = 'pdfjs-local-6.5.438';
const ANCIEN_CACHE_PDFJS = 'pdfjs-6.5.438';
const URLS_PDFJS = ['vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs'].map((f) => new URL(f, self.registration.scope).href);
const FICHIERS = [
  './', 'index.html', 'app.js', 'cerveau.js', 'donnees.js', 'stockage.js', 'bibliotheque.js', 'voix.js', 'photo.js', 'portrait.js', 'portraits/leo.jpg', 'portraits/gaby.jpg',
  'commun-ecrans.js', 'outils.js', 'ecran-outil.js', 'ecran-coller.js', 'ecran-partage.js', 'partage.js', 'partage-commun.js', 'ecran-equipe.js', 'ecran-appel.js', 'ecran-conference.js', 'ecran-fiche.js', 'ecran-reglages.js', 'theme.js', 'accroches.js', 'visage.js', 'ecran-menu.js',
  'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' : on contourne le cache HTTP pour ne pas précacher de vieux fichiers.
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((noms) => Promise.all(noms.filter((n) => (n.startsWith('avatar-') && n !== CACHE) || n === ANCIEN_CACHE_PDFJS).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Base IndexedDB « avatar » (version 2) : mêmes magasins et même montée de version que stockage.js, car le service worker peut ouvrir la base le premier.
function ouvrirBase() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('avatar', 2);
    r.onupgradeneeded = () => {
      const bd = r.result;
      if (!bd.objectStoreNames.contains('etat')) bd.createObjectStore('etat');
      if (!bd.objectStoreNames.contains('bibliotheque')) bd.createObjectStore('bibliotheque', { keyPath: 'id' }).createIndex('coach', 'coach');
      if (!bd.objectStoreNames.contains('partages')) bd.createObjectStore('partages', { keyPath: 'id' });
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => ko(r.error);
    r.onblocked = () => ko(new Error('Base bloquée'));
  });
}

async function rangerPartages(elements) {
  const bd = await ouvrirBase();
  try {
    await new Promise((ok, ko) => {
      const tx = bd.transaction('partages', 'readwrite');
      for (const el of elements) tx.objectStore('partages').put(el);
      tx.oncomplete = () => ok();
      tx.onabort = tx.onerror = () => ko(tx.error);
    });
  } finally { bd.close(); }
}

// POST ./partage : range chaque fichier ou le texte reçu dans « partages », prévient les fenêtres ouvertes, puis redirige vers l'appli (303).
async function recevoirPartage(req) {
  let code = "erreur";
  try {
    const elements = self.PartageCommun.elementsDePartage([...(await req.formData()).entries()]);
    if (elements.length) { await rangerPartages(elements); code = "1"; } else code = "vide";
  } catch { /* le partage n'a pas pu être gardé : l'appli le dit */ }
  if (code === "1") for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ type: 'partage' });
  return Response.redirect(new URL('./?partage=' + code, self.registration.scope).href, 303);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && req.url === new URL('./partage', self.registration.scope).href) {
    e.respondWith(recevoirPartage(req));
    return;
  }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // pdf.js : cache à l'exécution, cache d'abord (version figée, jamais périmé).

  if (URLS_PDFJS.includes(req.url)) {
    e.respondWith(caches.open(CACHE_PDFJS).then(async (c) => {
      const connu = await c.match(req);
      if (connu) return connu;
      const rep = await fetch(req);
      if (rep.status === 200) c.put(req, rep.clone()).catch(() => {});
      return rep;
    }));
    return;
  }
  // Jamais d'interception ni de cache pour Gemini (ni pour tout autre site).
  if (url.hostname === 'generativelanguage.googleapis.com' || url.origin !== self.location.origin) return;
  const reseau = fetch(req, { cache: 'no-cache' }).then((rep) => {
    if (rep.status === 200) { // pas de 206 (réponse partielle) dans le cache
      const copie = rep.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copie)).catch(() => {}));
    }
    return rep;
  });
  // Réseau d'abord ; au bout de 4 s on sert le cache s'il a quelque chose, sinon on attend le réseau.
  const cache = () => caches.match(req, { ignoreSearch: true });
  const delai = new Promise((resolve) => setTimeout(() => resolve(cache().then((c) => c || reseau)), 4000));
  e.respondWith(Promise.race([reseau, delai]).catch(async () => (await cache()) || Response.error()));
});

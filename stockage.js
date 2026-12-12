// Stockage IndexedDB : un seul magasin « etat », une seule entrée « principal ».
// Remplace localStorage (trop petit pour photos et longues conversations).
import { charger } from "./donnees.js";

const MAGASIN = "etat";
const BIBLIOTHEQUE = "bibliotheque";
const PARTAGES = "partages";
const CLE = "principal";
const ANCIENNES_CLES = ["avatar.donnees", "avatar.reglages"];

export function ouvrir(nomBase = "avatar") {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(nomBase, 2);
    r.onupgradeneeded = () => {
      // Chaque magasin n'est créé que s'il manque : un téléphone en v1 garde son état intact.
      const bd = r.result;
      if (!bd.objectStoreNames.contains(MAGASIN)) bd.createObjectStore(MAGASIN);
      if (!bd.objectStoreNames.contains(BIBLIOTHEQUE)) bd.createObjectStore(BIBLIOTHEQUE, { keyPath: "id" }).createIndex("coach", "coach");
      if (!bd.objectStoreNames.contains(PARTAGES)) bd.createObjectStore(PARTAGES, { keyPath: "id" });
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => ko(r.error);
    r.onblocked = () => ko(new Error("Base bloquée"));
  });
}

function lireEntree(base) {
  return new Promise((ok, ko) => {
    const r = base.transaction(MAGASIN, "readonly").objectStore(MAGASIN).get(CLE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

// Écrit avec put (remplace) ou add (échoue si l'entrée existe : résultat "existe").
function ecrire(base, etat, methode) {
  return new Promise((ok) => {
    try {
      let existe = false;
      const tx = base.transaction(MAGASIN, "readwrite");
      tx.oncomplete = () => ok(true);
      tx.onabort = () => ok(existe ? "existe" : false);
      const r = tx.objectStore(MAGASIN)[methode](etat, CLE);
      r.onerror = () => { if (r.error && r.error.name === "ConstraintError") existe = true; };
    } catch {
      ok(false);
    }
  });
}

// Renvoie false si le navigateur refuse (quota, erreur) ; l'écriture est validée à la fin de la transaction.
export async function ecrireEtat(base, etat) {
  return (await ecrire(base, etat, "put")) === true;
}

// --- Bibliothèque de documents (magasins « bibliotheque » et « partages ») ---

function lireTout(base, magasin, coach) {
  return new Promise((ok, ko) => {
    try {
      const st = base.transaction(magasin, "readonly").objectStore(magasin);
      const r = coach === undefined ? st.getAll() : st.index("coach").getAll(coach);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    } catch (e) { ko(e); }
  });
}

// Exécute une écriture ; true si la transaction est validée, false sinon (quota, erreur).
function ecrireMagasin(base, magasin, action) {
  return new Promise((ok) => {
    try {
      const tx = base.transaction(magasin, "readwrite");
      tx.oncomplete = () => ok(true);
      tx.onabort = tx.onerror = () => ok(false);
      action(tx.objectStore(magasin));
    } catch {
      ok(false);
    }
  });
}

export function lireDocuments(base, coach) { return lireTout(base, BIBLIOTHEQUE, coach); }

// Renvoie false si le navigateur refuse (quota, erreur).
export function ecrireDocument(base, doc) {
  return ecrireMagasin(base, BIBLIOTHEQUE, (st) => st.put(doc));
}

// Relit le document et le réécrit dans une MÊME transaction : `modifier(doc)` (synchrone) change le document sur place et renvoie false pour ne rien écrire.
// Un document supprimé entre-temps n'est jamais recréé. Renvoie true si le document a été réécrit.
export function majDocument(base, id, modifier) {
  return new Promise((ok) => {
    let ecrit = false;
    try {
      const tx = base.transaction(BIBLIOTHEQUE, "readwrite");
      tx.oncomplete = () => ok(ecrit);
      tx.onabort = tx.onerror = () => ok(false);
      const st = tx.objectStore(BIBLIOTHEQUE);
      st.get(id).onsuccess = (e) => {
        const doc = e.target.result;
        if (!doc || modifier(doc) === false) return;
        ecrit = true;
        st.put(doc);
      };
    } catch {
      ok(false);
    }
  });
}

export function supprimerDocument(base, id) {
  return ecrireMagasin(base, BIBLIOTHEQUE, (st) => st.delete(id));
}

export function supprimerDocumentsDe(base, coach) {
  return ecrireMagasin(base, BIBLIOTHEQUE, (st) => {
    st.index("coach").openKeyCursor(IDBKeyRange.only(coach)).onsuccess = (e) => {
      const c = e.target.result;
      if (c) { st.delete(c.primaryKey); c.continue(); }
    };
  });
}

export function lirePartages(base) { return lireTout(base, PARTAGES); }

export function retirerPartage(base, id) {
  return ecrireMagasin(base, PARTAGES, (st) => st.delete(id));
}

// Les lectures d'une même base sont mises à la queue : pas de migration en double dans la session.
const files = new WeakMap();

// Lit l'état et dit s'il vient vraiment d'IndexedDB (fiable) ou d'un secours (localStorage, migration non écrite) : {etat, fiable}.
export function lireEtatDetail(base, local = localStorage) {
  const suite = (files.get(base) || Promise.resolve()).then(() => lireEtatSeul(base, local));
  files.set(base, suite.catch(() => {}));
  return suite;
}

export async function lireEtat(base, local = localStorage) {
  return (await lireEtatDetail(base, local)).etat;
}

// Supprime les documents des coachs disparus, seulement si la liste des coachs est fiable : après un secours elle ne contient que les coachs de départ,
// et le ménage effacerait la bibliothèque des coachs créés par Nico. Renvoie le nombre de coachs nettoyés (0 sans rien faire).
export async function nettoyerOrphelins(base, lecture, idsCoachs) {
  if (!lecture || !lecture.fiable) return 0;
  return supprimerOrphelins(base, idsCoachs);
}

// Lit l'état ; si la base est vide, migre l'ancien localStorage (effacé seulement après écriture réussie).
async function lireEtatSeul(base, local) {
  let stocke;
  try { stocke = await lireEntree(base); } catch { return { etat: charger(local), fiable: false }; }
  if (stocke) return { etat: stocke, fiable: true };
  const etat = charger(local);
  const res = await ecrire(base, etat, "add");
  if (res === "existe") {
    // Un autre onglet a migré entre-temps : on rend son résultat, sans rien écraser.
    try { const autre = await lireEntree(base); return { etat: autre || etat, fiable: !!autre }; } catch { return { etat, fiable: false }; }
  }
  if (res === true) {
    // Une clé illisible (JSON corrompu) est gardée : on pourrait la récupérer à la main.
    for (const k of ANCIENNES_CLES) {
      try {
        const brut = local.getItem(k);
        if (brut != null) JSON.parse(brut);
        local.removeItem(k);
      } catch { /* corrompue ou erreur : on la garde */ }
    }
  }
  return { etat, fiable: res === true };
}

// Remplace des documents de façon sûre : les nouveaux sont écrits d'abord ; si l'un échoue, ceux déjà écrits sont retirés et les anciens restent.
// Les nouveaux reçoivent des ids neufs. Les anciens ne sont supprimés qu'une fois tous les nouveaux en place. Renvoie true si tout est remplacé.
export async function remplacerBibliotheque(base, nouveaux, idsAnciens) {
  const ecrits = [];
  for (const d of nouveaux) {
    // Identifiant toujours neuf : un document du fichier ne peut jamais en écraser un ancien (ni le faire supprimer lors du retour en arrière).
    const doc = { ...d, id: `doc-${Date.now().toString(36)}-${ecrits.length}-${Math.random().toString(36).slice(2, 8)}` };
    if (await ecrireDocument(base, doc)) { ecrits.push(doc.id); continue; }
    for (const id of ecrits) await supprimerDocument(base, id);
    return false;
  }
  for (const id of idsAnciens) await supprimerDocument(base, id);
  return true;
}

// Supprime les documents dont le coach n'existe plus (suppression de coach interrompue, import) ; renvoie le nombre de coachs concernés.
export async function supprimerOrphelins(base, idsCoachs) {
  const connus = new Set(idsCoachs);
  const orphelins = new Set((await lireDocuments(base)).filter((d) => !connus.has(d.coach)).map((d) => d.coach));
  for (const c of orphelins) await supprimerDocumentsDe(base, c);
  return orphelins.size;
}

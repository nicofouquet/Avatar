// Bibliothèque de documents : découpage en passages et création d'un document (fonctions pures).
import { lireDocuments, ecrireDocument, majDocument } from "./stockage.js";

export const PASSAGE_MIN = 600;
export const PASSAGE_MAX = 900;
export const PASSAGES_MAX = 300;
export const TAILLE_MAX = 2 * 1024 * 1024; // octets UTF-8
const CHEVAUCHEMENT_MAX = 250; // une phrase plus longue n'est pas reprise

// Phrases d'un paragraphe : jusqu'à . ! ? … (guillemets fermants inclus), ou fin du paragraphe.
function phrasesDe(paragraphe) {
  return (paragraphe.match(/[^.!?…]+[.!?…]+["»”')\]]*|[^.!?…]+$/g) || [paragraphe])
    .map((s) => s.trim()).filter(Boolean);
}

// Coupe un bout de texte trop long à la dernière espace qui tient dans `place` caractères.
function couper(texte, place) {
  const i = texte.lastIndexOf(" ", place);
  const n = i > place / 2 ? i : place;
  return [texte.slice(0, n).trim(), texte.slice(n).trim()];
}

// Découpe en passages de 600 à 900 caractères (le dernier peut être plus court) :
// coupe aux fins de paragraphe puis de phrase, la dernière phrase d'un passage est reprise au début du suivant.
export function decouper(texte) {
  const unites = []; // {t, finParagraphe}
  for (const para of String(texte).replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const ph = phrasesDe(para.trim().replace(/\s*\n\s*/g, " "));
    ph.forEach((t, i) => unites.push({ t, fin: i === ph.length - 1 }));
  }
  const passages = [];
  let cur = "", derniere = "", neuf = false; // neuf : le passage en cours contient autre chose que la reprise
  let sep = " ";
  const fermer = () => {
    if (neuf) passages.push(cur);
    const reprise = derniere.length <= CHEVAUCHEMENT_MAX ? derniere : "";
    cur = reprise; neuf = false;
  };
  while (unites.length && passages.length <= PASSAGES_MAX) { // au-delà, nouveauDocument répondra trop_long : inutile de continuer
    const u = unites.shift();
    const liaison = cur ? sep : "";
    if (cur.length + liaison.length + u.t.length > PASSAGE_MAX) {
      if (cur.length >= PASSAGE_MIN) { unites.unshift(u); fermer(); continue; }
      // Passage trop court et phrase trop longue : on coupe la phrase pour remplir.
      const place = PASSAGE_MAX - cur.length - liaison.length;
      const [debut, reste] = couper(u.t, place);
      cur += liaison + debut; neuf = true; derniere = "";
      if (reste) unites.unshift({ t: reste, fin: u.fin });
      fermer();
      continue;
    }
    cur += liaison + u.t; neuf = true; derniere = u.t;
    sep = u.fin ? "\n\n" : " ";
    if (cur.length >= PASSAGE_MIN && u.fin) fermer();
  }
  if (neuf) passages.push(cur);
  return passages;
}

function nouvelId() {
  return "doc-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

// Document prêt à stocker, ou {erreur: "vide" | "trop_gros" | "trop_long"}.
export function nouveauDocument({ coach, titre, type, texte }) {
  const brut = String(texte ?? "");
  if (!brut.trim()) return { erreur: "vide" };
  const taille = new TextEncoder().encode(brut).length;
  if (taille > TAILLE_MAX) return { erreur: "trop_gros" };
  const passages = decouper(brut);
  if (!passages.length) return { erreur: "vide" };
  if (passages.length > PASSAGES_MAX) return { erreur: "trop_long" };
  return { id: nouvelId(), coach, titre, type, ajouteLe: Date.now(), taille, passages: passages.map((t) => ({ texte: t })) };
}

// ---------- Lecture d'un fichier ----------
// pdf.js (version 6.5.438, dossier vendor/pdfjs) est chargé à la demande (premier PDF ajouté), jamais au démarrage ; sw.js le garde en cache à la première utilisation.
export const URL_PDFJS = new URL("vendor/pdfjs/pdf.min.mjs", import.meta.url).href;
export const URL_PDFJS_WORKER = new URL("vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
const DELAI_PDF = 60000; // lecture d'un PDF : au plus 60 s
const TEXTE_MIN_PDF = 20; // en dessous (hors espaces), le PDF est une image : on ne peut pas le lire

export const MESSAGES_BIBLIOTHEQUE = {
  scanne: "Ce PDF est une image : je ne peux pas le lire. Copie-colle le texte si tu l'as.",
  trop_gros: "Fichier trop gros (2 Mo maximum).",
  trop_long: "Document trop long : découpe-le.",
  vide: "Ce document ne contient pas de texte.",
  reseau: "Il faut du réseau pour lire ton premier PDF.",
  illisible: "Impossible de lire ce fichier.",
  protege: "Ce PDF est protégé par un mot de passe.",
  delai: "La lecture du PDF a pris trop de temps.",
  occupe: "Un document est déjà en cours de lecture : attends la fin.",
  memoire: "Mémoire du téléphone pleine : supprime des documents ou des conversations.",
};

async function chargerPdfjs() {
  const pdfjs = await import(URL_PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = URL_PDFJS_WORKER;
  return pdfjs;
}

// Texte d'un PDF : {texte}, ou {erreur: "trop_gros" | "reseau" | "illisible" | "scanne"}. `charger` : fournit pdf.js (remplaçable pour les tests).
export async function lirePdf(fichier, { charger = chargerPdfjs, delai = DELAI_PDF } = {}) {
  if (fichier.size > TAILLE_MAX) return { erreur: "trop_gros" };
  const lire = async () => {
    let pdfjs;
    try { pdfjs = await charger(); } catch { return { erreur: "reseau" }; }
    try {
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
      const pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const contenu = await (await doc.getPage(n)).getTextContent();
        pages.push(contenu.items.map((i) => (typeof i.str === "string" ? i.str + (i.hasEOL ? "\n" : "") : "")).join(" ").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").trim());
      }
      const texte = pages.filter(Boolean).join("\n\n");
      if (texte.replace(/\s/g, "").length < TEXTE_MIN_PDF) return { erreur: "scanne" };
      return { texte };
    } catch (e) {
      return { erreur: e && e.name === "PasswordException" ? "protege" : "illisible" };
    }
  };
  let minuteur;
  const trop = new Promise((ok) => { minuteur = setTimeout(() => ok({ erreur: "delai" }), delai); });
  try { return await Promise.race([lire(), trop]); } finally { clearTimeout(minuteur); }
}

// Document prêt à stocker depuis un fichier choisi (PDF ou texte), ou {erreur}.
export async function documentDepuisFichier(fichier, coach, options) {
  if (fichier.size > TAILLE_MAX) return { erreur: "trop_gros" };
  const nom = String(fichier.name || "Document");
  const pdf = /\.pdf$/i.test(nom) || fichier.type === "application/pdf";
  let texte;
  if (pdf) {
    const r = await lirePdf(fichier, options);
    if (r.erreur) return r;
    texte = r.texte;
  } else {
    try { texte = await fichier.text(); } catch { return { erreur: "illisible" }; }
  }
  return nouveauDocument({ coach, titre: nom.replace(/\.[^.]+$/, "") || "Document", type: pdf ? "pdf" : "texte", texte });
}

// Ajout d'un document à la bibliothèque d'un coach, par les trois entrées (« Ajouter », partage, « Coller ») : {doc} ou {message}.
// Un seul fichier à la fois (un PDF long ne doit pas être doublé) : ajoutOccupe() le dit, ajouterFichier répond alors « occupe ».
let ajoutEnCours = false;
export const ajoutOccupe = () => ajoutEnCours;

async function enregistrer(base, doc) {
  if (doc.erreur) return { message: MESSAGES_BIBLIOTHEQUE[doc.erreur] || MESSAGES_BIBLIOTHEQUE.illisible };
  if (!(await ecrireDocument(base, doc))) return { message: MESSAGES_BIBLIOTHEQUE.memoire };
  return { doc };
}

export async function ajouterFichier(base, coach, fichier, options) {
  if (ajoutEnCours) return { message: MESSAGES_BIBLIOTHEQUE.occupe };
  ajoutEnCours = true;
  try { return await enregistrer(base, await documentDepuisFichier(fichier, coach, options)); }
  finally { ajoutEnCours = false; }
}

export async function ajouterTexte(base, coach, titre, texte) {
  return enregistrer(base, nouveauDocument({ coach, titre, type: "texte", texte }));
}

export function tailleLisible(octets) {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

export const TOTAL_MAX_CONSEILLE = 20 * 1024 * 1024;
export const bibliothequeTropGrosse = (documents) => documents.reduce((s, d) => s + (d.taille || 0), 0) > TOTAL_MAX_CONSEILLE;

// ---------- Recherche ----------
// Source : documentation Gemini API (embeddings) vérifiée sur ai.google.dev (redirigé vers aistudio.google.com/docs/embeddings) et page des tarifs :
// gemini-embedding-001 (texte), gratuit en clé gratuite, `batchEmbedContents`, `taskType` RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY,
// `outputDimensionality` ; les vecteurs réduits doivent être normalisés par nos soins.
export const MODELE_EMBEDDING = "gemini-embedding-001";
export const DIMENSION = 256;
export const LOT = 20; // passages par requête
const DELAI_LOT = 15000; // ms par requête
const DELAI_QUESTION = 4000; // la question retarde la réponse : court
const SEUIL = 0.70; // similarité minimale (gemini-embedding-001, 256 dim. : essai réel 12/2026, pertinent ≈ 0,78, hors sujet ≈ 0,64)
const PAUSE_QUOTA = 30 * 60 * 1000; // après un 429, plus d'appel d'embedding pendant 30 min
let pauseJusque = 0;
export const reinitialiserQuota = () => { pauseJusque = 0; };
const enPause = (maintenant) => maintenant() < pauseJusque;
const signaler = (r, maintenant) => { if (r.erreur === "quota") pauseJusque = maintenant() + PAUSE_QUOTA; return r; };
const aVecteur = (p) => Array.isArray(p?.vecteur) && p.vecteur.length === DIMENSION; // un vieux vecteur d'une autre taille compte comme absent

// AbortSignal.timeout n'existe pas partout : contrôleur + minuteur en secours.
function signalDelai(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") return { signal: AbortSignal.timeout(ms), fin() {} };
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, fin: () => clearTimeout(t) };
}
const URL_EMBED = `https://generativelanguage.googleapis.com/v1beta/models/${MODELE_EMBEDDING}:batchEmbedContents`;

function normaliserVecteur(v) {
  const norme = Math.hypot(...v);
  return norme ? v.map((x) => x / norme) : v;
}

// Vecteurs des textes (même ordre), ou {vecteurs: null, erreur: "cle_absente" | "quota" | "hors_ligne" | "service"}. Ne lève jamais.
export async function vectoriser({ cle, textes, fetch = globalThis.fetch, type = "document", delai = DELAI_LOT }) {
  if (!cle) return { vecteurs: null, erreur: "cle_absente" };
  const liste = Array.isArray(textes) ? textes : [];
  const taskType = type === "requete" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT";
  const vecteurs = [];
  for (let i = 0; i < liste.length; i += LOT) {
    const lot = liste.slice(i, i + LOT);
    const arret = signalDelai(delai);
    try {
      const r = await fetch(URL_EMBED, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": cle },
        body: JSON.stringify({
          requests: lot.map((t) => ({ model: `models/${MODELE_EMBEDDING}`, content: { parts: [{ text: String(t) }] }, taskType, outputDimensionality: DIMENSION })),
        }),
        signal: arret.signal,
      });
      if (r.status === 429) return { vecteurs: null, erreur: "quota" };
      if (!r.ok) return { vecteurs: null, erreur: "service" };
      const data = await r.json().catch(() => null);
      const emb = data?.embeddings;
      if (!Array.isArray(emb) || emb.length !== lot.length) return { vecteurs: null, erreur: "service" };
      for (const e of emb) {
        const v = e?.values;
        if (!Array.isArray(v) || !v.length || !v.every((x) => typeof x === "number")) return { vecteurs: null, erreur: "service" };
        vecteurs.push(normaliserVecteur(v));
      }
    } catch (e) {
      return { vecteurs: null, erreur: e instanceof TypeError ? "hors_ligne" : "service" }; // délai dépassé = service
    } finally {
      arret.fin();
    }
  }
  return { vecteurs, erreur: null };
}

export function cosinus(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let s = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? s / Math.sqrt(na * nb) : 0;
}

const MOTS_COURANTS = new Set(("le la les un une des du de dans en et ou mais donc or ni car que qui quoi dont ce cet cette ces mon ma mes ton ta tes son sa ses notre votre leur leurs " +
  "je tu il elle on nous vous ils elles me te se lui y a au aux par pour sur sous avec sans chez est es sont suis etre ete fait faire pas ne plus tres comme si quand elle cela ca ici").split(" "));

const sansAccents = (t) => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const motsDe = (t) => new Set(sansAccents(t).split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !MOTS_COURANTS.has(m)));

// Les n passages (textes) qui partagent le plus de mots avec la question, sans accents ; ceux sans mot commun sont écartés.
export function motsCles(question, passages, n = 4) {
  const mq = motsDe(question);
  if (!mq.size) return [];
  return passages
    .map((texte, i) => { const mp = motsDe(texte); let s = 0; for (const m of mq) if (mp.has(m)) s++; return { texte, s, i }; })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, n)
    .map((x) => x.texte);
}

// Extraits (textes de passages) les plus utiles pour la question.
// Par sens (cosinus) pour les passages vectorisés si une clé est là et que le quota le permet ; par mots-clés pour les passages
// sans vecteur (fusionnés en alternance). Aucun passage vectorisé assez proche : mots-clés pour tout. Un passage sans aucun rapport n'est jamais renvoyé.
export async function chercherPassages({ question, documents, cle, fetch = globalThis.fetch, n = 4, maintenant = Date.now, seuil = SEUIL }) {
  const passages = (Array.isArray(documents) ? documents : []).flatMap((d) => (Array.isArray(d?.passages) ? d.passages : [])).filter((p) => p && typeof p.texte === "string");
  if (!passages.length || !String(question ?? "").trim()) return [];
  const avec = passages.filter(aVecteur);
  if (cle && avec.length && !enPause(maintenant)) {
    const r = signaler(await vectoriser({ cle, textes: [String(question)], fetch, type: "requete", delai: DELAI_QUESTION }), maintenant);
    if (r.vecteurs) {
      const q = r.vecteurs[0];
      const proches = avec
        .map((p, i) => ({ texte: p.texte, s: cosinus(q, p.vecteur), i }))
        .filter((x) => x.s >= seuil)
        .sort((a, b) => b.s - a.s || a.i - b.i)
        .map((x) => x.texte);
      if (proches.length) {
        const autres = motsCles(question, passages.filter((p) => !aVecteur(p)).map((p) => p.texte), n);
        const fusion = [];
        for (let k = 0; fusion.length < n && (k < proches.length || k < autres.length); k++) {
          if (k < proches.length) fusion.push(proches[k]);
          if (fusion.length < n && k < autres.length) fusion.push(autres[k]);
        }
        return fusion;
      }
    }
  }
  return motsCles(question, passages.map((p) => p.texte), n);
}

let vecteursEnCours = false;

// Calcule en arrière-plan les vecteurs manquants, lot par lot, en enregistrant après chaque lot réussi.
// S'arrête sur quota (pause de 30 min) / hors ligne / erreur : le reste sera fait plus tard. Ne lève jamais.
export async function completerVecteurs({ base, cle, fetch = globalThis.fetch, maintenant = Date.now }) {
  if (!cle) return { erreur: "cle_absente" };
  if (enPause(maintenant)) return { erreur: "quota" };
  if (vecteursEnCours) return { erreur: null };
  vecteursEnCours = true;
  try {
    const docs = await lireDocuments(base);
    for (const doc of docs) {
      const manquants = doc.passages.map((p, i) => (aVecteur(p) ? -1 : i)).filter((i) => i >= 0);
      for (let d = 0; d < manquants.length; d += LOT) {
        const indices = manquants.slice(d, d + LOT);
        const r = signaler(await vectoriser({ cle, textes: indices.map((i) => doc.passages[i].texte), fetch }), maintenant);
        if (!r.vecteurs) return { erreur: r.erreur };
        // Le document a pu être supprimé ou remplacé pendant le calcul : relecture et écriture dans une même transaction (jamais ressuscité).
        if (!(await majDocument(base, doc.id, (actuel) => {
          if (actuel.passages.length !== doc.passages.length) return false;
          indices.forEach((i, k) => { if (actuel.passages[i].texte === doc.passages[i].texte) actuel.passages[i].vecteur = r.vecteurs[k]; });
        }))) break;
      }
    }
    return { erreur: null };
  } catch {
    return { erreur: "service" };
  } finally {
    vecteursEnCours = false;
  }
}

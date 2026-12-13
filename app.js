// Navigation et état partagé. Les écrans vivent dans ecran-*.js ;
// la logique métier dans cerveau.js et donnees.js ; le stockage dans stockage.js.
import { normaliser, photoValide } from "./donnees.js";
import { ouvrir as ouvrirBase, lireEtatDetail, ecrireEtat, lireDocuments, nettoyerOrphelins } from "./stockage.js";
import { chercherPassages, completerVecteurs } from "./bibliotheque.js";
import { initEquipe } from "./ecran-equipe.js";
import { initAppel } from "./ecran-appel.js";
import { initConference } from "./ecran-conference.js";
import { initFiche } from "./ecran-fiche.js";
import { initReglages } from "./ecran-reglages.js";
import { initOutil } from "./ecran-outil.js";
import { initColler } from "./ecran-coller.js";
import { initPartage } from "./ecran-partage.js";
import { initMenu } from "./ecran-menu.js";
import { messageDePartage } from "./partage.js";
import { visage } from "./visage.js";
import { appliquerTheme, basculer } from "./theme.js";

const ETATS_TITRE = { neutre: "à l'écoute", joie: "sourit", rire: "rit", surprise: "est surpris·e", tristesse: "est touché·e", reflexion: "réfléchit", agacement: "fronce les sourcils" };
const MEMOIRE_PLEINE = "Mémoire du téléphone pleine : efface des conversations.";

const $ = (id) => document.getElementById(id);
let base = null, etat = null, lecture = null; // lecture : {etat, fiable}, voir stockage.js
let actuelId = null;
// Le coach ouvert, relu dans l'état à chaque fois : les objets sont remplacés après ajout, suppression ou import.
const coachDe = (id) => (etat && id && etat.avatars.find((c) => c.id === id)) || null;
const coachCourant = () => coachDe(actuelId);

navigator.storage?.persist?.().catch(() => {});

const initiales = (nom) => nom.split(/\s+/).filter(Boolean).map((m) => m[0]).slice(0, 2).join("").toUpperCase();


// Thème : « auto » suit le téléphone, y compris s'il change pendant l'utilisation. apercu : choix non enregistré (écran Réglages).
const sombreTel = window.matchMedia("(prefers-color-scheme: dark)");
function appliquerThemeCourant(apercu) {
  appliquerTheme(document.documentElement, apercu ?? etat?.reglages?.theme, sombreTel.matches);
}
sombreTel.addEventListener("change", () => appliquerThemeCourant());
// Bascule rapide de la barre d’accueil : l’inverse du thème affiché, enregistré puis appliqué.
function basculerTheme() {
  etat.reglages.theme = basculer(etat.reglages.theme, sombreTel.matches);
  appliquerThemeCourant();
  sauver(true);
}
let ecranCourant = "chargement", sansConfirmer = false;

const ecouteursEcran = [];
function montrer(nom) {
  ecranCourant = nom;
  for (const f of ecouteursEcran) f(nom);
  document.querySelectorAll(".ecran").forEach((e) => e.classList.toggle("actif", e.id === `ecran-${nom}`));
}

// Visage rond du coach : photo si valide, sinon initiale sur dégradé gris (la couleur du coach n'est qu'un point ailleurs).
// L'émotion n'est plus une pastille : elle se lit dans l'état écrit (« sourit », « réfléchit »…).
// agrandissable : un appui sur la photo l'affiche en grand (visionneuse).
function pastille(el, a, emotion, agrandissable = false) {
  el.style.background = "";
  el.replaceChildren(visage(a));
  el.onclick = null;
  el.style.cursor = "";
  el.title = emotion ? (ETATS_TITRE[emotion] || "") : "";
  if (agrandissable && photoValide(a.photo)) {
    el.style.cursor = "zoom-in";
    el.onclick = (e) => { e.stopPropagation(); ouvrirVisionneuse(a.photo, a.nom); };
  }
}

// Visionneuse : photo plein écran. Elle prend une entrée d'historique pour que le bouton retour d'Android la ferme sans quitter l'écran.
let visionneuseOuverte = false, fermetureEnCours = false;
function ouvrirVisionneuse(photo, nom) {
  if (visionneuseOuverte || !photoValide(photo)) return;
  visionneuseOuverte = true;
  fermetureEnCours = false;
  $("visio-img").src = photo;
  $("visio-img").alt = nom ? `Photo de ${nom}` : "";
  $("visionneuse").hidden = false;
  history.pushState({ ecran: ecranCourant, visionneuse: true }, "");
}
function masquerVisionneuse() {
  visionneuseOuverte = false;
  fermetureEnCours = false;
  $("visionneuse").hidden = true;
  $("visio-img").removeAttribute("src");
}
// popstate la masque ; un double appui ne doit reculer qu'une fois (sinon on quitterait l'écran).
function fermerVisionneuse() {
  if (!visionneuseOuverte || fermetureEnCours) return;
  fermetureEnCours = true;
  history.back();
}
$("visionneuse").onclick = fermerVisionneuse;

// Surcouches (tiroir de menu, panneau du bas) : chacune prend une entrée d'historique, comme la visionneuse,
// pour que le retour d'Android la ferme sans quitter l'écran. On les ferme toujours par history.back() :
// popstate les masque, puis lance l'éventuelle suite (« apres »), par exemple ouvrir un écran une fois le tiroir refermé.
const surcouches = []; // fonctions qui masquent chaque surcouche ouverte (la dernière est au-dessus)
let apresFermeture = null, retourEnCours = false;
function empiler(masquer) {
  surcouches.push(masquer);
  history.pushState({ ecran: ecranCourant, surcouche: true }, "");
}
function depiler() {
  const masquer = surcouches.pop();
  retourEnCours = false;
  if (masquer) masquer();
  const suite = apresFermeture;
  apresFermeture = null;
  if (suite) suite();
}
function fermerSurcouche(apres) {
  if (!surcouches.length) { if (apres) apres(); return; }
  if (apres) apresFermeture = apres;
  if (retourEnCours) return; // un double appui ne doit reculer qu'une fois
  retourEnCours = true;
  history.back();
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && surcouches.length) fermerSurcouche(); });

// Panneau du bas réutilisable : ouvrirPanneau({ titre, sous, contenu, auFermer }) ; contenu = un élément ou une liste d'éléments ;
// auFermer() est appelé quand le panneau se ferme (voile, retour Android, fermerPanneau). Rappeler ouvrirPanneau pendant qu'il est ouvert remplace son contenu.
// fermerPanneau(apres) le ferme puis appelle apres() (tout de suite s'il n'est pas ouvert).
let panneauOuvert = false, auFermerPanneau = null;
function masquerPanneau() {
  panneauOuvert = false;
  $("panneau").hidden = true;
  $("panneau-corps").replaceChildren();
  const f = auFermerPanneau;
  auFermerPanneau = null;
  if (f) f();
}
function ouvrirPanneau({ titre, sous = "", contenu, auFermer = null }) {
  $("panneau-titre").textContent = titre;
  $("panneau-sous").textContent = sous;
  $("panneau-sous").hidden = !sous;
  $("panneau-corps").replaceChildren(...[].concat(contenu));
  auFermerPanneau = auFermer;
  if (panneauOuvert) return;
  panneauOuvert = true;
  $("panneau").hidden = false;
  empiler(masquerPanneau);
}
function fermerPanneau(apres) {
  if (!panneauOuvert) { if (apres) apres(); return; }
  fermerSurcouche(apres);
}
$("panneau").addEventListener("click", (e) => { if (e.target === $("panneau")) fermerPanneau(); });

let delaiAlerte = 0;
function alerte(texte) {
  $("alerte").textContent = texte;
  $("alerte").hidden = false;
  clearTimeout(delaiAlerte);
  delaiAlerte = setTimeout(() => { $("alerte").hidden = true; }, 6000);
}

// Écrit l'état dans IndexedDB ; si le téléphone refuse, on prévient (l'appli reste utilisable).
async function sauver(silencieux = false) {
  const ok = await ecrireEtat(base, etat);
  if (!ok && !silencieux) alerte(MEMOIRE_PLEINE);
  return ok;
}

// Navigation : chaque écran quitté depuis la liste est une entrée d'historique,
// pour que le bouton retour d'Android revienne en arrière au lieu de fermer l'appli.
function aller(ecran) {
  history.pushState({ ecran }, "");
  afficher(ecran);
}
function afficher(ecran) {
  if (ecran === "chat" && coachCourant()) { appel.afficher(); montrer("chat"); }
  else if (ecran === "conference" && conference.ouverte()) { conference.afficher(); montrer("conference"); }
  else if (ecran === "fiche" && fiche.ouverte()) montrer("fiche");
  else if (ecran === "reglages") montrer("reglages");
  else if (ecran === "outil" && outil.ouverte()) montrer("outil");
  else if (ecran === "coller" && coller.ouverte()) montrer("coller");
  else if (ecran === "monequipe") { menu.dessinerEquipe(); montrer("monequipe"); }
  else if (ecran === "confpassees") { menu.dessinerConfs(); montrer("confpassees"); }
  else { equipe.dessiner(); montrer("liste"); }
}
function retour(sans = false, n = 1) {
  sansConfirmer = sans;
  history.go(-n);
}
window.addEventListener("popstate", (e) => {
  if (visionneuseOuverte) { masquerVisionneuse(); return; } // retour = fermer la photo, on reste sur l'écran
  if (surcouches.length) { depiler(); return; } // idem pour le tiroir de menu et le panneau du bas
  if (partage?.ouverte()) { partage.masquer(); return; } // idem pour la feuille de partage
  if (!etat) return;
  const cible = e.state?.ecran || "liste";
  const sans = sansConfirmer;
  sansConfirmer = false;
  if (ecranCourant === "fiche" && cible !== "fiche" && !sans && fiche.modifiee() && !confirm("Abandonner les modifications ?")) {
    history.pushState({ ecran: "fiche" }, ""); // on reste sur la fiche
    return;
  }
  afficher(cible);
});

function ouvrirChat(a) {
  if (actuelId !== a.id) $("message").value = ""; // le champ est partagé : on le vide en changeant de coach
  actuelId = a.id;
  aller("chat");
}

// Extraits de la bibliothèque d'un coach pour une question ; [] au moindre souci (la réponse part quand même).
async function chercherExtraits(coachId, question) {
  try {
    if (!base || !etat) return [];
    const documents = await lireDocuments(base, coachId);
    return await chercherPassages({ question, documents, cle: etat.reglages.cle });
  } catch { return []; }
}

// Calcule en arrière-plan les vecteurs manquants (au démarrage, au retour du réseau, après un ajout).
function completerEnFond() {
  if (base && etat?.reglages?.cle) completerVecteurs({ base, cle: etat.reglages.cle }).catch(() => {});
}
window.addEventListener("online", completerEnFond);

const ctx = {
  chercherExtraits, completerVecteurs: completerEnFond,
  $, pastille, ouvrirVisionneuse, sauver, aller, retour, alerte, appliquerTheme: appliquerThemeCourant,
  get etat() { return etat; },
  get base() { return base; },
  get actuelId() { return actuelId; },
  ecran: () => ecranCourant,
  surEcran: (f) => ecouteursEcran.push(f),
  coachCourant,
  coachDe,
  rafraichirFiche: (id) => fiche?.rafraichir(id),
  apresAjoutBibliotheque: (id) => fiche?.rafraichirBiblio(id),
  ouvrirChat, basculerTheme, ouvrirReglages: (section) => reglages.ouvrir(typeof section === "string" ? section : undefined),
  ouvrirMenu: () => menu.ouvrirMenu(), ouvrirAjoutCoach: (origine) => menu.ouvrirAjout(origine),
  surcoucheOuverte: () => surcouches.length > 0, empilerSurcouche: empiler, fermerSurcouche, ouvrirPanneau, fermerPanneau,
  ouvrirFiche: (a, origine) => fiche.ouvrir(a, origine),
  ouvrirOutil: (coachId, outilId) => outil.ouvrir(coachId, outilId),
  ouvrirColler: (coach) => coller.ouvrir(coach),
  ouvrirConference: (ids) => conference.ouvrir(ids),
  rouvrirConference: (c) => conference.rouvrir(c),
  apresSuppression(id) {
    appel.apresSuppression(id);
    if (actuelId === id) actuelId = null;
  },
  apresImport(avant, avantConf) { appel.apresImport(avant); conference.apresImport(avantConf); if (!coachCourant()) actuelId = null; },
  apresEffacement() { appel.apresEffacement(); conference.apresEffacement(); },
};
let equipe, appel, conference, fiche, reglages, outil, coller, partage, menu;

// Le service worker prévient quand un partage vient d'être rangé alors que l'appli est déjà ouverte.
navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "partage") partage?.verifier(); });

$("retour").onclick = () => retour();
$("vers-fiche").onclick = () => { const c = coachCourant(); if (c) fiche.ouvrir(c, "chat"); };
// Réglages : ouverts par le menu ☰ ou le bandeau de clé.
$("bandeau").onclick = () => reglages.ouvrir();

// Démarrage : ouverture de la base (avec migration de l'ancien localStorage), puis écran « Mon équipe ».
(async () => {
  try {
    base = await ouvrirBase();
    lecture = await lireEtatDetail(base);
    etat = normaliser(lecture.etat);
  } catch {
    $("chargement-texte").textContent = "Impossible d'ouvrir la mémoire du téléphone. Ferme puis rouvre l'appli.";
    return;
  }
  appliquerThemeCourant();
  equipe = initEquipe(ctx);
  appel = initAppel(ctx);
  conference = initConference(ctx);
  fiche = initFiche(ctx);
  reglages = initReglages(ctx);
  outil = initOutil(ctx);
  coller = initColler(ctx);
  partage = initPartage(ctx);
  menu = initMenu(ctx);
  const paramPartage = new URLSearchParams(location.search).get("partage");
  history.replaceState({ ecran: "liste" }, "", location.pathname + location.hash); // retire ?partage=… de l'adresse
  afficher("liste");
  window.avatarPret = true; // lu par le minuteur d'index.html
  appel.resumerTout(); // séances restées sans résumé : en arrière-plan, sans bloquer l'écran
  conference.resumerTout(); // idem pour les conférences terminées sans résumé
  nettoyerOrphelins(base, lecture, etat.avatars.map((a) => a.id)).catch(() => {}); // documents d'un coach supprimé dont l'effacement avait échoué
  completerEnFond(); // vecteurs manquants de la bibliothèque
  const messagePartage = messageDePartage(paramPartage);
  if (messagePartage) alerte(messagePartage);
  partage.verifier(); // documents reçus par « Partager vers Avatar Coach » pendant que l'appli était fermée
})();

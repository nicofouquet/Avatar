// Feuille « Ajouter à la bibliothèque de… » : propose les documents et textes reçus par « Partager vers Avatar Coach » (rangés par sw.js dans « partages »).
// Chaque élément en attente est traité un par un : choix d'un coach → même ajout que « Ajouter » / « Coller un texte », puis retrait du partage.
import { lirePartages, retirerPartage } from "./stockage.js";
import { ajouterFichier, ajouterTexte } from "./bibliotheque.js";
import { titreDePartage, libelleDePartage } from "./partage.js";

export function initPartage(ctx) {
  const { $ } = ctx;
  let ouverte = false, courant = null, occupe = false, verification = false, entreeHistorique = false, fermetureEnCours = false;

  const prenomDe = (c) => c.nom.split(/\s+/)[0] || c.nom;

  function dessiner() {
    $("partage-quoi").textContent = libelleDePartage(courant);
    $("partage-msg").textContent = "";
    $("partage-liste").replaceChildren(...ctx.etat.avatars.map((c) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button"; b.className = "carte";
      const p = document.createElement("div");
      p.className = "pastille";
      ctx.pastille(p, c, null);
      const t = document.createElement("div");
      t.className = "texte";
      const nom = document.createElement("div");
      nom.className = "nom"; nom.textContent = c.nom;
      t.appendChild(nom);
      b.append(p, t);
      b.onclick = () => choisir(c.id);
      li.appendChild(b);
      return li;
    }));
  }

  function bloquer(oui) {
    occupe = oui;
    $("partage-liste").querySelectorAll("button").forEach((b) => { b.disabled = oui; });
    $("partage-annuler").disabled = oui;
  }

  async function choisir(coachId) {
    if (occupe || !courant || !ctx.coachDe(coachId)) return;
    const el = courant;
    bloquer(true);
    try {
      let r;
      if (el.type === "fichier") {
        $("partage-msg").textContent = /\.pdf$/i.test(el.nom) || el.fichier.type === "application/pdf" ? "Lecture du PDF…" : "Lecture du fichier…";
        // Titre = nom du fichier sans extension (comme « Ajouter ») ; le fichier garde son nom d'origine, ou celui du titre partagé si l'appli n'en a pas donné.
        const f = el.fichier.name ? el.fichier : new File([el.fichier], el.nom, { type: el.fichier.type });
        r = await ajouterFichier(ctx.base, coachId, f);
      } else {
        r = await ajouterTexte(ctx.base, coachId, titreDePartage(el), el.texte);
      }
      if (r.message) { $("partage-msg").textContent = r.message; return; } // le partage reste : autre coach ou « Annuler »
      await retirerPartage(ctx.base, el.id);
      const coach = ctx.coachDe(coachId);
      ctx.alerte(`« ${r.doc.titre} » ajouté à la bibliothèque${coach ? ` de ${prenomDe(coach)}` : ""}.`);
      ctx.apresAjoutBibliotheque(coachId);
      ctx.completerVecteurs();
      courant = null;
    } finally {
      bloquer(false);
    }
    suivant();
  }

  $("partage-annuler").onclick = async () => {
    if (occupe || !courant) return;
    const el = courant;
    courant = null;
    await retirerPartage(ctx.base, el.id);
    suivant();
  };

  // Passe à l'élément suivant en attente, ou ferme la feuille s'il n'y en a plus.
  async function suivant() {
    let attente = [];
    try { attente = (await lirePartages(ctx.base)).sort((a, b) => a.ajouteLe - b.ajouteLe); } catch { /* base illisible : on ferme */ }
    if (!attente.length || !ctx.etat.avatars.length) { fermer(); return; }
    courant = attente[0];
    dessiner();
    if (!ouverte) ouvrirFeuille();
  }

  function ouvrirFeuille() {
    ouverte = true; fermetureEnCours = false;
    $("feuille-partage").hidden = false;
    history.pushState({ ecran: ctx.ecran(), partage: true }, "");
    entreeHistorique = true;
  }

  // Le bouton retour d'Android masque la feuille sans retirer les partages : ils reviendront au prochain démarrage.
  function masquer() {
    ouverte = false; entreeHistorique = false; fermetureEnCours = false; courant = null;
    $("feuille-partage").hidden = true;
  }
  function fermer() {
    if (!ouverte) return;
    if (entreeHistorique && !fermetureEnCours) { fermetureEnCours = true; history.back(); return; } // popstate masque
    masquer();
  }

  // Lit les partages en attente (au démarrage, et quand sw.js prévient) et ouvre la feuille s'il y en a.
  async function verifier() {
    if (ouverte || verification || !ctx.base || !ctx.etat) return;
    verification = true;
    try { await suivant(); } finally { verification = false; }
  }

  return { verifier, masquer, ouverte: () => ouverte };
}

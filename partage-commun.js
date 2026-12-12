// Logique pure du partage Android, commune au service worker (importScripts) et à l'appli (via partage.js).
// Script classique (pas de import/export) : il se pose sur globalThis.PartageCommun.
(function (g) {
  const nettoyer = (v) => (typeof v === "string" ? v.trim() : "");

  // Transforme les champs d'un formulaire partagé (paires [nom, valeur], comme FormData.entries()) en éléments à ranger dans « partages » :
  //   {id, type: "fichier", fichier, nom, ajouteLe}  ou  {id, type: "texte", titre, texte, ajouteLe}.
  // Avec au moins un fichier, le texte qui l'accompagne est ignoré (les applis y mettent le plus souvent le nom du fichier).
  function elementsDePartage(entrees, { nouvelId, maintenant } = {}) {
    const id = nouvelId || ((i) => `partage-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 8)}`);
    const quand = (maintenant || Date.now)();
    let titre = "", texte = "", url = "";
    const fichiers = [];
    for (const [nom, valeur] of entrees) {
      if (typeof valeur === "string") {
        if (nom === "title") titre = nettoyer(valeur);
        else if (nom === "text") texte = nettoyer(valeur);
        else if (nom === "url") url = nettoyer(valeur);
      } else if (valeur && valeur.size > 0) fichiers.push(valeur);
    }
    const sortie = [];
    if (fichiers.length) {
      for (const f of fichiers) sortie.push({ id: id(sortie.length), type: "fichier", fichier: f, nom: f.name || titre || "Document", ajouteLe: quand });
      return sortie;
    }
    const corps = url && !texte.includes(url) ? [texte, url].filter(Boolean).join("\n") : texte;
    if (corps) sortie.push({ id: id(0), type: "texte", titre, texte: corps, ajouteLe: quand });
    return sortie;
  }

  // Titre du document créé : titre partagé, sinon début du texte, sinon date. Pour un fichier : son nom.
  function titreDePartage(el) {
    if (el.type === "fichier") return el.nom || "Document";
    if (el.titre) return el.titre;
    const ligne = String(el.texte || "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).find(Boolean) || "";
    if (!ligne) return `Texte partagé du ${new Date(el.ajouteLe || Date.now()).toLocaleDateString("fr-FR")}`;
    return ligne.length > 60 ? ligne.slice(0, 60).trimEnd() + "…" : ligne;
  }

  const libelleDePartage = (el) => `${el.type === "fichier" ? "Document" : "Texte"} : ${titreDePartage(el)}`;

  // Message affiché à l'ouverture de l'appli selon `?partage=` (null : rien à dire). « vide » : le partage ne contenait ni fichier ni texte utilisable.
  function messageDePartage(param) {
    if (param === "erreur") return "Le partage n'a pas pu être gardé : réessaie.";
    if (param === "vide") return "Rien à ajouter dans ce partage.";
    return null;
  }

  g.PartageCommun = { elementsDePartage, titreDePartage, libelleDePartage, messageDePartage };
})(globalThis);

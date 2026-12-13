// Écran « Réglages » : clé, service portraits (adresse, mot de passe), prénom, texte commun, rappels de confidentialité et d'export, export / import.
import { exporter, importer, conversationsPerdues, conferencesPerdues, bibliothequeRemplacee, documentsRetires } from "./donnees.js";
import { lireDocuments, remplacerBibliotheque, supprimerOrphelins } from "./stockage.js";
import { URL_PORTRAITS } from "./portrait.js";

const TRENTE_JOURS = 30 * 24 * 3600 * 1000;

export function initReglages(ctx) {
  const { $ } = ctx;

  function rappels() {
    const r = ctx.etat.reglages;
    $("r-gratuite").hidden = $("r-payante").checked;
    const quand = r.dernierExport ? Date.parse(r.dernierExport) : NaN;
    $("r-rappel").hidden = !(Number.isNaN(quand) || Date.now() - quand > TRENTE_JOURS);
  }

  // Thème : l'aperçu est immédiat, le choix n'est gardé qu'à « Enregistrer » ; en quittant l'écran, le thème enregistré revient.
  let themeChoisi = "auto";
  const montrerTheme = () => document.querySelectorAll("[data-theme-choix]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeChoix === themeChoisi)));
  document.querySelectorAll("[data-theme-choix]").forEach((b) => {
    b.onclick = () => { themeChoisi = b.dataset.themeChoix; montrerTheme(); ctx.appliquerTheme(themeChoisi); };
  });
  ctx.surEcran((nom) => { if (nom !== "reglages") ctx.appliquerTheme(); });

  // section : "sauvegarde" fait défiler jusqu'à Exporter / Importer (entrée « Exporter / importer » du menu).
  function ouvrir(section) {
    const etat = ctx.etat;
    $("r-cle").value = etat.reglages.cle;
    $("r-prenom").value = etat.reglages.prenom;
    $("r-portrait-url").value = etat.reglages.portraitUrl || URL_PORTRAITS;
    $("r-portrait-mdp").value = etat.reglages.portraitMotDePasse || "";
    $("r-commun").value = etat.commun;
    $("r-payante").checked = !!etat.reglages.clePayante;
    themeChoisi = ["clair", "sombre"].includes(etat.reglages.theme) ? etat.reglages.theme : "auto";
    montrerTheme();
    $("r-msg").textContent = "";
    rappels();
    ctx.aller("reglages");
    if (section === "sauvegarde") requestAnimationFrame(() => $("r-sauvegarde").scrollIntoView({ block: "start" }));
  }

  $("r-payante").onchange = rappels;
  $("reglages-annuler").onclick = () => ctx.retour(false);
  $("reglages-ok").onclick = async () => {
    const etat = ctx.etat;
    etat.reglages.cle = $("r-cle").value.trim();
    etat.reglages.prenom = $("r-prenom").value.trim() || "Nico";
    const url = $("r-portrait-url").value.trim();
    etat.reglages.portraitUrl = url === URL_PORTRAITS ? "" : url; // l'adresse par défaut n'est pas figée : celle du code reste valable
    etat.reglages.portraitMotDePasse = $("r-portrait-mdp").value.trim();
    etat.reglages.clePayante = $("r-payante").checked;
    etat.reglages.theme = themeChoisi;
    etat.commun = $("r-commun").value;
    ctx.retour(false);
    await ctx.sauver();
  };

  $("exporter").onclick = async () => {
    const etat = ctx.etat;
    let documents;
    try { documents = await lireDocuments(ctx.base); } catch { $("r-msg").textContent = "Impossible de lire la bibliothèque : export annulé."; return; }
    const nom = `avatar-fiches-${new Date().toLocaleDateString("sv-SE")}.json`; // AAAA-MM-JJ, date locale
    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(new Blob([exporter(etat, documents)], { type: "application/json" }));
    lien.download = nom;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
    etat.reglages.dernierExport = new Date().toISOString();
    rappels();
    $("r-msg").textContent = `Fichier ${nom} créé.`;
    await ctx.sauver();
  };

  $("importer").onclick = () => $("fichier").click();
  $("fichier").onchange = async () => {
    const f = $("fichier").files[0];
    $("fichier").value = "";
    if (!f) return;
    const etat = ctx.etat;
    let contenu;
    try { contenu = await f.text(); } catch { $("r-msg").textContent = "Impossible de lire le fichier."; return; }
    const res = importer(etat, contenu);
    if (!res.ok) { $("r-msg").textContent = res.erreur; return; }
    let actuels = [];
    try { actuels = await lireDocuments(ctx.base); } catch { if (res.documents) { $("r-msg").textContent = "Impossible de lire la bibliothèque : import annulé."; return; } }
    // Un fichier v2 remplace les coachs ; il peut aussi remplacer ou retirer des conversations du téléphone : on demande d'abord.
    let v2 = false;
    try { v2 = JSON.parse(contenu).version === 2; } catch { /* déjà validé par importer */ }
    if (v2) {
      const parties = ["tes coachs (fiches, photos, mémoires)"];
      if (conversationsPerdues(etat.conversations, res.etat.conversations)) parties.push("tes conversations");
      if (conferencesPerdues(etat.conferences, res.etat.conferences)) parties.push("tes conférences");
      if (bibliothequeRemplacee(actuels, res.documents)) parties.push("ta bibliothèque de documents");
      else if (!res.documents && documentsRetires(actuels, res.etat.avatars).length) parties.push("les documents des coachs que le fichier retire (ils seront effacés)");
      const texte = `Ce fichier remplacera ${parties.length > 1 ? `${parties.slice(0, -1).join(", ")} et ${parties[parties.length - 1]}` : parties[0]}. Continuer ?`;
      if (!confirm(texte)) return;
    }
    const avant = etat.conversations; // l'ancien objet reste intact : importer a travaillé sur une copie
    const avantConf = etat.conferences;
    Object.assign(etat, res.etat);
    ctx.apresImport(avant, avantConf);
    $("r-commun").value = etat.commun;
    $("r-msg").textContent = "Coachs importés.";
    await ctx.sauver();
    // Bibliothèque : clé absente du fichier → celle du téléphone reste ; sinon elle est remplacée (les vecteurs sont recalculés ensuite).
    if (res.documents) {
      // Les nouveaux documents sont écrits d'abord, les anciens supprimés seulement ensuite : en cas d'échec, l'ancienne bibliothèque reste.
      const ok = await remplacerBibliotheque(ctx.base, res.documents, actuels.map((d) => d.id));
      if (!ok) $("r-msg").textContent = "Coachs importés. La bibliothèque n'a pas pu être importée : l'ancienne est conservée.";
    } else {
      // Fichier sans bibliothèque : on garde celle du téléphone, sauf les documents des coachs que l'import a retirés.
      try { await supprimerOrphelins(ctx.base, etat.avatars.map((a) => a.id)); } catch { /* sans gravité : ces documents ne sont jamais lus */ }
    }
    ctx.completerVecteurs();
  };

  $("effacer").onclick = async () => {
    if (!confirm("Effacer toutes les conversations et conférences ? Les fiches sont gardées.")) return;
    ctx.etat.conversations = {};
    ctx.apresEffacement();
    $("r-msg").textContent = "Conversations et conférences effacées.";
    await ctx.sauver();
  };

  return { ouvrir };
}

// Menu ☰ (tiroir), écran « Mon équipe », écran « Conférences passées », panneau « Ajouter un coach ».
import { ajouterCoach } from "./donnees.js";
import { confsPassees, libelleEquipe } from "./accroches.js";
import { visage, cerveau, seSouvient } from "./visage.js";

export function initMenu(ctx) {
  const { $ } = ctx;
  const tiroir = $("menu"), voile = $("voile-menu");
  let ouvert = false, dernierFocus = null;

  // ---------- Tiroir ----------
  function majTiroir() {
    const etat = ctx.etat;
    const prenom = (etat.reglages.prenom || "").trim() || "Nico";
    $("menu-prenom").textContent = prenom;
    $("menu-initiale").textContent = ([...prenom][0] || "N").toUpperCase();
    $("menu-equipe").textContent = libelleEquipe(etat.avatars.length);
    $("menu-n-equipe").textContent = String(etat.avatars.length);
    const n = confsPassees(etat).length;
    $("menu-n-confs").textContent = n ? String(n) : "";
    majBascule();
  }
  // La bascule reflète le thème affiché (en « auto », celui du téléphone).
  function majBascule() {
    const sombre = document.documentElement.getAttribute("data-theme") === "sombre";
    document.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.themeSet === "sombre") === sombre)));
  }
  new MutationObserver(majBascule).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  function masquerTiroir() {
    ouvert = false;
    tiroir.classList.remove("open"); voile.classList.remove("show");
    tiroir.style.transform = "";
    tiroir.setAttribute("aria-hidden", "true");
    $("vers-menu").setAttribute("aria-expanded", "false");
    if (dernierFocus && document.contains(dernierFocus)) dernierFocus.focus({ preventScroll: true });
    dernierFocus = null;
  }
  function ouvrirMenu() {
    if (ouvert) return;
    ouvert = true;
    dernierFocus = document.activeElement;
    majTiroir();
    $("menu-apropos-texte").hidden = true; $("menu-apropos").setAttribute("aria-expanded", "false");
    tiroir.classList.add("open"); voile.classList.add("show");
    tiroir.setAttribute("aria-hidden", "false");
    $("vers-menu").setAttribute("aria-expanded", "true");
    ctx.empilerSurcouche(masquerTiroir);
    setTimeout(() => { if (ouvert) $("menu-fermer").focus({ preventScroll: true }); }, 50);
  }
  const fermerMenu = (apres) => (ouvert ? ctx.fermerSurcouche(apres) : apres && apres());

  $("menu-fermer").onclick = () => fermerMenu();
  voile.onclick = () => fermerMenu();
  $("menu-equipe-b").onclick = () => fermerMenu(() => ctx.aller("monequipe"));
  $("menu-confs").onclick = () => fermerMenu(() => ctx.aller("confpassees"));
  $("menu-ajout").onclick = () => fermerMenu(() => ouvrirAjout("liste"));
  $("menu-reglages").onclick = () => fermerMenu(() => ctx.ouvrirReglages());
  $("menu-sauvegarde").onclick = () => fermerMenu(() => ctx.ouvrirReglages("sauvegarde"));
  $("menu-apropos").onclick = () => {
    const t = $("menu-apropos-texte");
    t.hidden = !t.hidden;
    $("menu-apropos").setAttribute("aria-expanded", String(!t.hidden));
    if (!t.hidden) t.scrollIntoView({ block: "nearest" });
  };
  // Version : nom du cache de l'appli (avatar-vNN), « inconnue » hors ligne ou sans service worker.
  (async () => {
    let v = "inconnue";
    try { const nom = (await caches.keys()).find((k) => k.startsWith("avatar-")); if (nom) v = nom.slice("avatar-".length); } catch { /* pas de cache disponible */ }
    $("menu-version").textContent = v;
  })();

  document.querySelectorAll("[data-theme-set]").forEach((b) => {
    b.onclick = () => {
      ctx.etat.reglages.theme = b.dataset.themeSet; // "clair" | "sombre"
      ctx.appliquerTheme();
      ctx.sauver(true);
    };
  });

  // Glisser vers la gauche pour fermer (doigt ou souris)
  (() => {
    let x0 = null, dx = 0, aGlisse = false;
    tiroir.addEventListener("pointerdown", (e) => { if (e.target.closest("button") && e.pointerType === "mouse") return; x0 = e.clientX; dx = 0; aGlisse = false; });
    tiroir.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      dx = Math.min(0, e.clientX - x0);
      if (dx < -6) { aGlisse = true; tiroir.classList.add("dragging"); tiroir.style.transform = `translateX(${dx}px)`; }
    });
    const fin = () => {
      if (x0 === null) return;
      x0 = null;
      tiroir.classList.remove("dragging");
      if (dx < -70) fermerMenu(); else tiroir.style.transform = "";
      // Le clic qui suit le relâchement est avalé ; ensuite le drapeau retombe, pour qu'un glissement annulé n'avale pas un clic ultérieur.
      setTimeout(() => { aGlisse = false; }, 60);
    };
    // Après un glissement, le clic qui suit le relâchement est avalé (aucune entrée activée par erreur).
    tiroir.addEventListener("click", (e) => { if (aGlisse) { e.stopPropagation(); e.preventDefault(); aGlisse = false; } }, true);
    tiroir.addEventListener("pointerup", fin);
    tiroir.addEventListener("pointercancel", fin);
    tiroir.addEventListener("pointerleave", fin);
  })();

  // ---------- Mon équipe ----------
  function dessinerEquipe() {
    const liste = ctx.etat.avatars;
    $("monequipe-vide").hidden = liste.length > 0;
    $("monequipe-liste").replaceChildren(...liste.map((a) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "membre";
      b.setAttribute("aria-label", `${a.nom}, ${a.lien}${seSouvient(a) ? ", se souvient de toi" : ""}. Ouvrir la fiche`);
      const av = document.createElement("span"); av.className = "av"; av.appendChild(visage(a));
      const texte = document.createElement("span"); texte.className = "texte";
      const nom = document.createElement("div"); nom.className = "nom"; nom.textContent = a.nom;
      const role = document.createElement("div"); role.className = "role";
      const point = document.createElement("span"); point.className = "dot"; point.style.background = a.couleur;
      role.append(point, document.createTextNode(a.lien));
      texte.append(nom, role);
      b.append(av, texte);
      if (seSouvient(a)) b.appendChild(cerveau(false));
      const fleche = document.createElement("span"); fleche.className = "fleche"; fleche.setAttribute("aria-hidden", "true"); fleche.textContent = "›";
      b.appendChild(fleche);
      b.onclick = () => ctx.ouvrirFiche(a, "monequipe");
      return b;
    }));
  }
  $("monequipe-retour").onclick = () => ctx.retour();
  $("monequipe-ajouter").onclick = () => ouvrirAjout("monequipe");

  // ---------- Conférences passées ----------
  function dessinerConfs() {
    const passees = confsPassees(ctx.etat);
    $("confs-vide").hidden = passees.length > 0;
    $("confs").replaceChildren(...passees.map((c) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "carte conf-passee";
      const quand = new Date(c.date);
      const date = Number.isNaN(quand.getTime()) ? "" : `${quand.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} ${quand.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
      const noms = c.participants.map((id) => { const a = ctx.etat.avatars.find((x) => x.id === id); return a ? a.nom.split(/\s+/)[0] : id; });
      b.textContent = [date, noms.join(", ")].filter(Boolean).join(" · ");
      b.onclick = () => ctx.rouvrirConference(c);
      return b;
    }));
  }
  $("confpassees-retour").onclick = () => ctx.retour();

  // ---------- Ajouter un coach (panneau du bas) ----------
  // origine : écran d'où l'on vient, pour le retour depuis la fiche du nouveau coach.
  function ouvrirAjout(origine = "liste") {
    const f = document.createElement("form");
    f.className = "form-panneau"; f.style.display = "grid"; f.style.gap = "12px";
    const champ = (texte, aide) => {
      const l = document.createElement("label");
      const i = document.createElement("input");
      i.autocomplete = "off"; i.placeholder = aide;
      l.append(document.createTextNode(texte), i);
      return [l, i];
    };
    const [lNom, nom] = champ("Nom du nouveau coach", "ex. Marie");
    const [lLien, lien] = champ("Son rôle", "ex. sport et santé");
    const annuler = document.createElement("button");
    annuler.type = "button"; annuler.className = "bouton second"; annuler.textContent = "Annuler";
    annuler.onclick = () => ctx.fermerPanneau();
    const ok = document.createElement("button");
    ok.type = "submit"; ok.className = "bouton"; ok.textContent = "Ajouter";
    const rang = document.createElement("div"); rang.className = "rang"; rang.append(annuler, ok);
    f.append(lNom, lLien, rang);
    let enCours = false;
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (enCours) return;
      enCours = true; ok.disabled = true;
      // Même logique qu'avant : nom ou rôle vide → « Nouveau coach » / « Coach » (voir ajouterCoach).
      Object.assign(ctx.etat, ajouterCoach(ctx.etat, { nom: nom.value, lien: lien.value }));
      const neuf = ctx.etat.avatars[ctx.etat.avatars.length - 1];
      ctx.etat.reglages.coachAccueil = neuf.id; // l'accueil affichera ce coach au retour
      await ctx.sauver();
      ctx.fermerPanneau(() => ctx.ouvrirFiche(neuf, origine));
    };
    ctx.ouvrirPanneau({ titre: "Ajouter un coach", sous: "Donne-lui un nom et un rôle ; tu pourras ensuite régler sa fiche.", contenu: f });
    setTimeout(() => nom.focus({ preventScroll: true }), 50);
  }

  return { ouvrirMenu, fermerMenu, dessinerEquipe, dessinerConfs, ouvrirAjout };
}

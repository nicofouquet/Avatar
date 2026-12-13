// Accueil : carrousel de petits avatars, grand portrait 4:5 qui glisse (les deux sont synchronisés),
// « Appeler », « Conférence », fiche. Le coach affiché est retenu dans etat.reglages.coachAccueil.
import { photoValide } from "./donnees.js";
import { accrocheDe, coachAccueil, peutConference } from "./accroches.js";
import { visage, cerveau, seSouvient } from "./visage.js";

const SVG = "http://www.w3.org/2000/svg";
const ICONE_LUNE = '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
const ICONE_SOLEIL = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';

export function initEquipe(ctx) {
  const { $ } = ctx;
  const strip = $("strip"), stage = $("stage");
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const comportement = reduit ? "auto" : "smooth";
  let courant = 0; // position du coach affiché dans etat.avatars
  let cibleAuto = null, delaiAuto = 0, delaiRetenu = 0; // cibleAuto : défilement lancé par le code, que l’écouteur de scroll doit ignorer
  const lancerAuto = (x) => { cibleAuto = x; clearTimeout(delaiAuto); delaiAuto = setTimeout(() => { cibleAuto = null; }, 700); };
  // Le coach retenu n’est enregistré qu’une fois le mouvement terminé (dernier coach seulement).
  function retenirPlusTard() { clearTimeout(delaiRetenu); delaiRetenu = setTimeout(retenir, 200); }
  function retenir() {
    clearTimeout(delaiRetenu);
    const a = coach();
    if (a && ctx.etat.reglages.coachAccueil !== a.id) { ctx.etat.reglages.coachAccueil = a.id; ctx.sauver(true); }
  }

  const liste = () => ctx.etat.avatars;
  const coach = () => liste()[courant] || null;
  const accueilActif = () => ctx.ecran() === "liste" && !ctx.surcoucheOuverte();

  function puce(a, i) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.dataset.i = String(i);
    b.setAttribute("aria-label", `${a.nom}, ${a.lien}${seSouvient(a) ? ", se souvient de toi" : ""}`);
    const av = document.createElement("span"); av.className = "av"; av.appendChild(visage(a));
    const lbl = document.createElement("span"); lbl.className = "lbl"; lbl.textContent = a.nom;
    b.append(av, lbl);
    if (seSouvient(a)) b.appendChild(cerveau(false));
    return b;
  }

  function puceAjout() {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip add"; b.dataset.ajout = "1";
    b.setAttribute("aria-label", "Ajouter un coach");
    const av = document.createElement("span"); av.className = "av";
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "i"); svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = '<path d="M12 6v12M6 12h12"/>';
    av.appendChild(svg);
    const lbl = document.createElement("span"); lbl.className = "lbl"; lbl.textContent = "Ajouter";
    b.append(av, lbl);
    return b;
  }

  function diapo(a, i, n) {
    const d = document.createElement("article");
    d.className = "slide"; d.setAttribute("aria-roledescription", "diapositive");
    d.setAttribute("aria-label", `${i + 1} sur ${n} : ${a.nom}`);
    const p = document.createElement("div");
    p.className = "portrait" + (photoValide(a.photo) ? " zoom" : "");
    p.appendChild(visage(a));
    const nom = document.createElement("h2"); nom.className = "coach-name"; nom.textContent = a.nom;
    if (seSouvient(a)) nom.appendChild(cerveau(true));
    const role = document.createElement("span"); role.className = "coach-role";
    const point = document.createElement("span"); point.className = "dot"; point.style.background = a.couleur;
    role.append(point, document.createTextNode(a.lien));
    const hook = document.createElement("p"); hook.className = "coach-hook"; hook.textContent = accrocheDe(a);
    d.append(p, nom, role, hook);
    return d;
  }

  function actualiserSelection() {
    const a = coach();
    [...strip.querySelectorAll(".chip[data-i]")].forEach((b, k) => b.setAttribute("aria-current", String(k === courant)));
    $("appeler").disabled = !a;
    $("appeler-texte").textContent = a ? `Appeler ${a.nom}` : "Appeler";
    $("voir-fiche").disabled = !a;
    $("voir-fiche").textContent = a ? `Voir la fiche de ${a.nom} ›` : "Voir la fiche ›";
    const conf = peutConference(ctx.etat);
    $("conference").disabled = !conf;
    $("conf-aide").hidden = conf;
    $("prec").disabled = courant <= 0;
    $("suiv").disabled = courant >= liste().length - 1;
  }

  function centrerPuce(comp) {
    const p = strip.children[courant];
    if (p) strip.scrollTo({ left: p.offsetLeft - strip.clientWidth / 2 + p.offsetWidth / 2, behavior: comp });
  }

  // Affiche le coach d'indice i. deScene : le mouvement vient du glissement du grand portrait (il n'a pas à être recentré).
  function aller(i, { deScene = false, instantane = false, memoriser = true } = {}) {
    const n = liste().length;
    if (!n) { courant = 0; actualiserSelection(); return; }
    i = Math.max(0, Math.min(n - 1, i));
    const change = i !== courant;
    courant = i;
    actualiserSelection();
    const comp = instantane ? "auto" : comportement;
    centrerPuce(comp);
    if (!deScene && stage.clientWidth) { lancerAuto(i * stage.clientWidth); stage.scrollTo({ left: i * stage.clientWidth, behavior: comp }); }
    if (change && memoriser) retenirPlusTard();
  }

  function selectionner(id) {
    const i = liste().findIndex((a) => a.id === id);
    if (i >= 0) aller(i);
  }

  function dessiner() {
    const etat = ctx.etat;
    $("bandeau").hidden = !!etat.reglages.cle;
    const n = etat.avatars.length;
    const id = coachAccueil(etat);
    courant = Math.max(0, etat.avatars.findIndex((a) => a.id === id));
    strip.replaceChildren(...etat.avatars.map(puce), puceAjout());
    if (n) stage.replaceChildren(...etat.avatars.map((a, i) => diapo(a, i, n)));
    else {
      const v = document.createElement("p");
      v.className = "vide-accueil"; v.textContent = "Aucun coach pour le moment. Touche « Ajouter » pour en créer un.";
      stage.replaceChildren(v);
    }
    actualiserSelection();
    positionner();
    requestAnimationFrame(positionner); // l'écran est affiché juste après : on recale quand les tailles sont connues
  }
  function positionner() {
    if (!stage.clientWidth) return;
    stage.scrollLeft = courant * stage.clientWidth;
    centrerPuce("auto");
  }
  ctx.surEcran((nom) => { if (nom === "liste") requestAnimationFrame(positionner); });
  addEventListener("resize", positionner);

  // Grand portrait → petits avatars
  let raf = 0;
  stage.addEventListener("scroll", () => {
    // Tant qu'un défilement lancé par le code se poursuit, le délai de garde est réarmé (sinon il lâcherait en plein mouvement).
    if (cibleAuto !== null) { clearTimeout(delaiAuto); delaiAuto = setTimeout(() => { cibleAuto = null; }, 700); }
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (!stage.clientWidth || !liste().length) return;
      if (cibleAuto !== null) { if (Math.abs(stage.scrollLeft - cibleAuto) < 2) cibleAuto = null; return; } // défilement lancé par le code : on ne le contredit pas
      const i = Math.round(stage.scrollLeft / stage.clientWidth);
      if (i !== courant) aller(i, { deScene: true });
    });
  }, { passive: true });
  stage.addEventListener("scrollend", () => { cibleAuto = null; retenir(); });

  // Glisser à la souris (le doigt utilise le défilement natif et le scroll-snap)
  let glisse = false;
  (() => {
    let bas = false, x0 = 0, s0 = 0, dx = 0;
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      bas = true; x0 = e.clientX; s0 = stage.scrollLeft; dx = 0; glisse = false;
      stage.classList.add("dragging"); stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!bas) return;
      dx = e.clientX - x0;
      if (Math.abs(dx) > 5) glisse = true;
      stage.scrollLeft = s0 - dx;
    });
    const fin = () => {
      if (!bas) return;
      bas = false;
      const w = stage.clientWidth, depart = Math.round(s0 / w);
      let cible = depart;
      if (dx < -w * 0.12) cible = depart + 1; else if (dx > w * 0.12) cible = depart - 1;
      cible = Math.max(0, Math.min(liste().length - 1, cible));
      lancerAuto(cible * w);
      stage.scrollTo({ left: cible * w, behavior: comportement });
      setTimeout(() => stage.classList.remove("dragging"), reduit ? 0 : 450);
      aller(cible, { deScene: true });
    };
    stage.addEventListener("pointerup", fin);
    stage.addEventListener("pointercancel", fin);
  })();

  // Un appui sur le grand portrait (sans glissement) l'ouvre en grand s'il y a une photo.
  stage.addEventListener("click", (e) => {
    if (glisse) { glisse = false; return; }
    const a = coach();
    const cible = document.elementFromPoint(e.clientX, e.clientY);
    if (a && photoValide(a.photo) && cible && cible.closest(".portrait")) ctx.ouvrirVisionneuse(a.photo, a.nom);
  });

  // Carrousel : glisser à la souris, appui sur une puce
  (() => {
    let bas = false, bouge = false, x0 = 0, s0 = 0;
    strip.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      bas = true; bouge = false; x0 = e.clientX; s0 = strip.scrollLeft;
    });
    strip.addEventListener("pointermove", (e) => {
      if (!bas) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 5) { bouge = true; strip.classList.add("dragging"); }
      if (bouge) strip.scrollLeft = s0 - dx;
    });
    const fin = () => { bas = false; strip.classList.remove("dragging"); };
    strip.addEventListener("pointerup", fin);
    strip.addEventListener("pointerleave", fin);
    strip.addEventListener("click", (e) => {
      if (bouge) { bouge = false; e.preventDefault(); return; }
      const p = e.target.closest(".chip");
      if (!p) return;
      if (p.dataset.ajout) ctx.ouvrirAjoutCoach("liste"); else aller(+p.dataset.i);
    });
  })();

  $("prec").onclick = () => aller(courant - 1);
  $("suiv").onclick = () => aller(courant + 1);
  document.addEventListener("keydown", (e) => {
    if (!accueilActif() || (e.target.closest && e.target.closest("input, textarea, select"))) return;
    if (e.key === "ArrowRight") { e.preventDefault(); aller(courant + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); aller(courant - 1); }
  });

  // Barre : ☰ ouvre le tiroir de menu ; bascule clair / sombre.
  $("vers-menu").onclick = () => ctx.ouvrirMenu();
  $("bascule-theme").onclick = () => ctx.basculerTheme();
  const majIconeTheme = () => {
    const sombre = document.documentElement.getAttribute("data-theme") === "sombre";
    $("icone-theme").innerHTML = sombre ? ICONE_SOLEIL : ICONE_LUNE;
    $("bascule-theme").setAttribute("aria-label", sombre ? "Passer en mode clair" : "Passer en mode sombre");
  };
  new MutationObserver(majIconeTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  majIconeTheme();

  // Actions
  $("appeler").onclick = () => { const a = coach(); if (a) ctx.ouvrirChat(a); };
  $("voir-fiche").onclick = () => { const a = coach(); if (a) ctx.ouvrirFiche(a, "liste"); };

  // Panneau « Nouvelle conférence » : avatars à cocher (coche en surimpression), le coach de l'accueil est pré-coché.
  $("conference").onclick = () => {
    if (!peutConference(ctx.etat)) return;
    const choisis = new Set();
    if (coach()) choisis.add(coach().id);
    const grille = document.createElement("div"); grille.className = "pick"; grille.setAttribute("role", "group"); grille.setAttribute("aria-label", "Coachs de la conférence");
    const boutons = liste().map((a) => {
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("aria-label", a.nom);
      const av = document.createElement("span"); av.className = "av";
      const coche = document.createElement("span"); coche.className = "tick";
      coche.innerHTML = '<svg class="i" viewBox="0 0 24 24" style="stroke-width:2.4"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
      av.append(visage(a), coche);
      const lbl = document.createElement("span"); lbl.className = "lbl"; lbl.textContent = a.nom;
      b.append(av, lbl);
      b.onclick = () => { choisis.has(a.id) ? choisis.delete(a.id) : choisis.add(a.id); maj(); };
      return [a, b];
    });
    grille.append(...boutons.map(([, b]) => b));
    const annuler = document.createElement("button");
    annuler.type = "button"; annuler.className = "bouton second"; annuler.textContent = "Annuler";
    annuler.onclick = () => ctx.fermerPanneau();
    const lancer = document.createElement("button");
    lancer.type = "button"; lancer.className = "bouton"; lancer.textContent = "Lancer";
    lancer.onclick = () => {
      const ids = liste().filter((a) => choisis.has(a.id)).map((a) => a.id);
      if (ids.length < 2 || ids.length > 4) return;
      ctx.fermerPanneau(() => ctx.ouvrirConference(ids));
    };
    const rang = document.createElement("div"); rang.className = "rang"; rang.append(annuler, lancer);
    const maj = () => {
      boutons.forEach(([a, b]) => b.setAttribute("aria-pressed", String(choisis.has(a.id))));
      const n = choisis.size;
      lancer.disabled = n < 2 || n > 4;
      const sous = $("panneau-sous");
      sous.hidden = false;
      sous.textContent = n < 2 ? "Choisis de 2 à 4 coachs." : n > 4 ? "4 coachs au maximum." : `${n} coachs sélectionnés.`;
    };
    ctx.ouvrirPanneau({ titre: "Nouvelle conférence", sous: "Choisis de 2 à 4 coachs.", contenu: [grille, rang] });
    maj();
  };

  return { dessiner, selectionner, get coachSelectionne() { return coach(); } };
}

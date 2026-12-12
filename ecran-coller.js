// Écran « Coller un texte » : titre + texte collé, ajouté à la bibliothèque d'un coach.
import { ajouterTexte } from "./bibliotheque.js";

export function initColler(ctx) {
  const { $ } = ctx;
  let coachId = null;

  function ouvrir(coach) {
    coachId = coach.id;
    $("coller-pour").textContent = `Pour la bibliothèque de ${coach.nom}.`;
    $("coller-titre").value = "";
    $("coller-texte").value = "";
    $("coller-msg").textContent = "";
    $("coller-ok").disabled = false;
    ctx.aller("coller");
  }

  $("coller-retour").onclick = () => ctx.retour();
  $("coller-ok").onclick = async () => {
    if (!coachId || $("coller-ok").disabled) return;
    const titre = $("coller-titre").value.trim() || `Texte collé du ${new Date().toLocaleDateString("fr-FR")}`;
    $("coller-ok").disabled = true;
    const r = await ajouterTexte(ctx.base, coachId, titre, $("coller-texte").value);
    $("coller-ok").disabled = false;
    if (r.message) { $("coller-msg").textContent = r.message; return; }
    coachId = null;
    ctx.retour(true);
    ctx.completerVecteurs();
  };

  return { ouvrir, ouverte: () => !!coachId };
}

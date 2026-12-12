// Écran « Outil » : la fiche d'un outil du catalogue d'un coach (à quoi ça sert, comment faire, durée, effet, contre-indications, source).
import { outilDe } from "./outils.js";

export function initOutil(ctx) {
  let ouvert = false;
  const { $ } = ctx;

  // Une rubrique : titre + contenu ; masquée si le contenu est vide.
  function rubrique(id, contenu) {
    $(id).hidden = !contenu;
    if (contenu) $(`${id}-texte`).textContent = contenu;
  }

  function ouvrir(coachId, outilId) {
    const coach = ctx.coachDe(coachId);
    const o = outilDe(coach || coachId, outilId);
    if (!o) return;
    ouvert = true;
    $("o-nom").textContent = o.nom;
    $("o-coach").textContent = coach ? `Outil de ${coach.nom}` : "";
    $("o-coach").hidden = !coach;
    rubrique("o-but", o.but);
    const etapes = (o.etapes || []).filter(Boolean);
    $("o-etapes-bloc").hidden = !etapes.length;
    $("o-etapes").replaceChildren(...etapes.map((e) => { const li = document.createElement("li"); li.textContent = e; return li; }));
    rubrique("o-duree", o.duree);
    rubrique("o-effet", o.effet);
    rubrique("o-nepas", o.nePasSi);
    const url = o.source && o.source.url;
    $("o-source").hidden = !url;
    if (url) { $("o-source").href = url; $("o-source").target = "_blank"; $("o-source").rel = "noopener"; }
    $("corps-outil").scrollTop = 0;
    ctx.aller("outil");
  }

  $("outil-retour").onclick = () => ctx.retour();
  return { ouvrir, ouverte: () => ouvert };
}

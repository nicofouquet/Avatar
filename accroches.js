// Accueil : phrase d'accroche des coachs de départ, coach retenu, possibilité de lancer une conférence.
export const ACCROCHES = {
  gaby: "Prendre le temps de comprendre ce qui se passe en toi, sans jugement.",
  leo: "Bouger un peu chaque jour, à ton rythme, sans culpabiliser.",
  claire: "Voir clair dans tes comptes et décider sereinement.",
  samir: "Avancer sur ce qui compte, une étape claire après l’autre.",
  ines: "Mieux se comprendre, mieux se dire les choses.",
};

// Un coach créé par Nico (« neuf ») ou inconnu n'a pas d'accroche.
export function accrocheDe(coach) {
  if (!coach || coach.neuf || typeof coach.id !== "string") return "";
  return Object.hasOwn(ACCROCHES, coach.id) ? ACCROCHES[coach.id] : "";
}

// Id du coach affiché à l'accueil : le dernier retenu s'il existe encore, sinon le premier, sinon null.
export function coachAccueil(etat) {
  const liste = Array.isArray(etat?.avatars) ? etat.avatars : [];
  const retenu = etat?.reglages?.coachAccueil;
  if (retenu && liste.some((a) => a && a.id === retenu)) return retenu;
  return liste[0]?.id ?? null;
}

// Une conférence réunit 2 à 4 coachs : il en faut au moins 2 dans l'équipe.
export function peutConference(etat) {
  return Array.isArray(etat?.avatars) && etat.avatars.length >= 2;
}

// Menu : phrase sous le prénom dans le tiroir.
export function libelleEquipe(n) {
  if (!n) return "Aucun coach dans ton équipe";
  return `${n} coach${n > 1 ? "s" : ""} dans ton équipe`;
}

// Conférences passées : celles qui sont complètes, la plus récente d'abord (l'état n'est pas modifié).
export function confsPassees(etat) {
  const liste = Array.isArray(etat?.conferences) ? etat.conferences : [];
  return liste.filter((c) => c && c.id && Array.isArray(c.participants) && Array.isArray(c.messages)).reverse();
}

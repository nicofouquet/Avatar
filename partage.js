// Accès de l'appli à la logique du partage (le script classique partage-commun.js est aussi chargé par sw.js).
import "./partage-commun.js";

export const { elementsDePartage, titreDePartage, libelleDePartage, messageDePartage } = globalThis.PartageCommun;

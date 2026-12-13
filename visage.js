// Visage d'un coach (accueil, Mon équipe) : photo si valide, sinon initiale sur dégradé gris ; marque 🧠 « se souvient de toi ».
import { photoValide } from "./donnees.js";

export function visage(a) {
  if (photoValide(a.photo)) {
    const img = document.createElement("img");
    img.alt = ""; img.src = a.photo; img.draggable = false;
    return img;
  }
  const ph = document.createElement("div");
  ph.className = "ph"; ph.setAttribute("aria-hidden", "true");
  const s = document.createElement("span");
  s.textContent = ([...(a.nom || "").trim()][0] || "?").toUpperCase();
  ph.appendChild(s);
  return ph;
}

// 🧠 : ce coach se souvient de Nico (discret ; lu à voix haute par les lecteurs d'écran).
export function cerveau(grand = false) {
  const c = document.createElement("span");
  c.className = "cerveau" + (grand ? " grand" : ""); c.textContent = "🧠";
  c.title = "Se souvient de toi"; c.setAttribute("role", "img"); c.setAttribute("aria-label", "Se souvient de toi");
  return c;
}

export const seSouvient = (a) => !!(a && a.memoire && a.memoire.texte);

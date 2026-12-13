// Thème clair / sombre : « auto » suit le téléphone, « clair » et « sombre » sont des choix faits dans l'appli.
const COULEUR_BARRE = { clair: "#F6F5F2", sombre: "#121416" };

export function themeEffectif(reglage, prefereSombre) {
  if (reglage === "clair" || reglage === "sombre") return reglage;
  return prefereSombre ? "sombre" : "clair";
}

// Pose data-theme sur la racine (<html>) et la couleur de la barre du téléphone. Renvoie le thème appliqué.
export function appliquerTheme(racine, reglage, prefereSombre) {
  const theme = themeEffectif(reglage, prefereSombre);
  racine.setAttribute("data-theme", theme);
  const meta = racine.ownerDocument?.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = COULEUR_BARRE[theme];
  return theme;
}

// Bascule rapide : l'inverse du thème actuellement affiché.
export function basculer(reglage, prefereSombre) {
  return themeEffectif(reglage, prefereSombre) === "clair" ? "sombre" : "clair";
}

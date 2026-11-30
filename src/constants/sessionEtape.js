// Session « étape » : agent connecté par badge sur une étape (POST /login/badge?codeBarre=…&etapeId=…).
// Ses droits viennent uniquement de la liste « etapes » renvoyée par le serveur, jamais des privilèges LIG.
// Les pages d'administration (login/mot de passe) gardent le contrôle par privilèges.

/** Écrans de process ouverts par chaque étape (comparaison insensible à la casse). */
export const ECRANS_ETAPES = {
  COLLECTE: ["/collecteList", "/Collages", "/uniforme", "/service"],
  RECEPTION: ["/Receptions"],
  TRI: ["/tri"],
  LAVAGE: ["/Lavages", "/chargement"],
  SECHAGE: ["/Sechages"],
  PLIAGE: ["/Pliages"],
  STOCKAGE: ["/stockage-arsenal"],
  LIVRAISON: ["/Livraisons", "/remise"],
  DISTRIBUTION: ["/distribution", "/distUniforme", "/distChambre"],
};

const minus = (p) => String(p || "").replace(/\/+$/, "").toLowerCase();
const codeDe = (e) => String(e?.code ?? "").toUpperCase();

export const estSessionEtape = (auth) =>
  auth?.mode === "badge" && auth?.etapeId != null && auth?.admin !== true;

export const codesHabilites = (auth) =>
  new Set((Array.isArray(auth?.etapes) ? auth.etapes : []).map(codeDe).filter(Boolean));

export function etapeDuChemin(pathname) {
  const p = minus(pathname);
  return Object.keys(ECRANS_ETAPES).find((code) => ECRANS_ETAPES[code].some((c) => minus(c) === p)) || null;
}

/** Écrans ouverts à tout le personnel (contenu filtré sur l'agent connecté). */
export const ECRANS_TOUS_PERSONNELS = ["/Reclamations", "/collecte"];

export function cheminAutorise(auth, pathname) {
  if (ECRANS_TOUS_PERSONNELS.some((c) => minus(c) === minus(pathname))) return true;
  const code = etapeDuChemin(pathname);
  return !!code && codesHabilites(auth).has(code);
}

/** Écran de l'étape choisie au badge, sinon le premier écran habilité. */
export function routeParDefautEtape(auth) {
  const codes = codesHabilites(auth);
  const choisie = codeDe(auth?.etape);
  if (choisie && codes.has(choisie) && ECRANS_ETAPES[choisie]) return ECRANS_ETAPES[choisie][0];
  const premier = Object.keys(ECRANS_ETAPES).find((c) => codes.has(c));
  return premier ? ECRANS_ETAPES[premier][0] : null;
}

/** Menu limité aux écrans des étapes habilitées (sans regarder les privilèges). */
export function filtrerMenuEtape(items, auth) {
  return items
    .map((item) => {
      if (!item.children) return item.path && cheminAutorise(auth, item.path) ? item : null;
      const children = item.children.filter((c) => c.path && cheminAutorise(auth, c.path));
      return children.length ? { ...item, children } : null;
    })
    .filter(Boolean);
}

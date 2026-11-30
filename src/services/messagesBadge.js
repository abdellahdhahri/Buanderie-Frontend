/**
 * Traduit une erreur de connexion par badge en message compréhensible par l'agent.
 * Le détail technique (Cubix, HTTP, JSON…) reste dans la console pour le support.
 */

const MESSAGES = {
  nonHabilite: (etape) => (etape
    ? `Accès refusé : vous n'êtes pas habilité à l'étape « ${etape} ». Contactez votre responsable.`
    : "Accès refusé : vous n'êtes pas habilité à cette étape. Contactez votre responsable."),
  badgeInconnu: "Badge non reconnu. Vérifiez votre badge ou contactez votre responsable.",
  inactif: "Votre compte est désactivé. Contactez votre responsable.",
  sansAccesBuanderie: "Votre compte n'a pas accès à la buanderie. Contactez votre responsable.",
  sessionExpiree: "Votre session a expiré. Scannez à nouveau votre badge.",
  indisponible: "Service d'authentification indisponible. Réessayez dans un instant ou contactez le support.",
  configuration: "La connexion par badge n'est pas configurée. Contactez le support.",
  generique: "Connexion par badge impossible. Réessayez ou contactez votre responsable.",
};

/** Nom d'étape cité par le serveur : « Vous n'êtes pas habilité pour l'étape « Tri » ». */
const etapeCitee = (texte) => texte.match(/[ée]tape\s*[«"]\s*([^»"]+?)\s*[»"]/i)?.[1] || null;

/**
 * @param {string} brut   message renvoyé par le serveur (ou par fetch)
 * @param {object} [ctx]  { status, etapeNom }
 */
export function messageBadgeLisible(brut, { status, etapeNom } = {}) {
  const texte = String(brut || "").trim();
  const t = texte.toLowerCase();

  if (/habilit/.test(t) && !/buanderie/.test(t)) return MESSAGES.nonHabilite(etapeCitee(texte) || etapeNom);
  if (/non habilit.*buanderie|buanderie.*non habilit/.test(t)) return MESSAGES.sansAccesBuanderie;
  if (/inactif|désactiv|desactiv/.test(t)) return MESSAGES.inactif;
  if (/non configur|cle-badge|clé \(cubix/.test(t)) return MESSAGES.configuration;
  if (/session|jeton invalide|expir/.test(t)) return MESSAGES.sessionExpiree;
  if (/réponse.*non reconnue|reponse.*non reconnue|ni jeton|aucun jeton/.test(t)) return MESSAGES.indisponible;
  if (/introuvable|non reconnu|inconnu|badge invalide|invalid/.test(t)) return MESSAGES.badgeInconnu;
  if (/cubix|injoignable|http \d|json|erreur interne|failed to fetch|networkerror|load failed|timeout|délai/.test(t)
    || (status != null && status >= 500)) return MESSAGES.indisponible;
  if (status === 401 || status === 403) return MESSAGES.nonHabilite(etapeNom);
  if (status === 404) return MESSAGES.badgeInconnu;

  // Message serveur déjà lisible (court, sans jargon) : on le garde
  if (texte && texte.length <= 140 && !/exception|null|\{|\}|\bat\b\s/i.test(texte)) return texte;
  return MESSAGES.generique;
}

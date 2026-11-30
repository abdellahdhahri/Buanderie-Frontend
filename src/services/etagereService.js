import { apiFetch } from "./api";

/* ═══════════════════════════════════════════════════════════════════════════
   Étagères : stockage temporaire en buanderie (backend /api/etageres)
   ═══════════════════════════════════════════════════════════════════════════ */

const BASE = "/api/etageres";
const enc = encodeURIComponent;

const query = (params = {}) => {
  const q = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "all")
    .map(([k, v]) => `${k}=${enc(v)}`)
    .join("&");
  return q ? `?${q}` : "";
};

/** Appel API : renvoie le JSON ou lève une Error portant le message métier du backend. */
async function request(endpoint, options) {
  const response = await apiFetch(`${BASE}${endpoint}`, options);
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message =
      (data && typeof data === "object" && (data.message || data.erreur || data.error)) ||
      (typeof data === "string" && data) ||
      `Erreur ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

export const STATUTS_ETAGERE = ["VIDE", "DISPONIBLE", "PLEINE"];

/** Couleur de badge (kit Badge) par statut d'étagère. */
export const STATUT_VARIANT = { VIDE: "secondary", DISPONIBLE: "success", PLEINE: "danger" };

/** Message renvoyé quand le linge n'est pas du service de l'étagère (forçage possible). */
export const estErreurService = (message = "") =>
  /mauvaise étagère|réservée aux uniformes|étagère d'uniformes/i.test(message);

export const etagereService = {
  /** Filtres : serviceId, actif, q, statut (VIDE | DISPONIBLE | PLEINE). */
  rechercher: (filtres = {}) => request(query(filtres)),
  detail: (idOuCode) => request(`/${enc(idOuCode)}`),
  contenu: (idOuCode, { categorie, q } = {}) => request(`/${enc(idOuCode)}/linges${query({ categorie, q })}`),

  creer: (etagere) => request("", { method: "POST", body: JSON.stringify(etagere) }),
  modifier: (id, etagere) => request(`/${id}`, { method: "PUT", body: JSON.stringify(etagere) }),
  supprimer: (id) => request(`/${id}`, { method: "DELETE" }),

  localiser: (codeOuTag) => request(`/localiser${query({ codeOuTag })}`),
  suggerer: (codeOuTag) => request(`/suggestion${query({ codeOuTag })}`),

  /** codeBarreEtagere absent = étagère suggérée ; forcer = ignorer le contrôle de service. */
  ranger: ({ codeOuTag, matriculeAgent, codeBarreEtagere, forcer = false }) =>
    request(`/ranger${query({ codeOuTag, matriculeAgent, codeBarreEtagere, forcer: forcer ? "true" : undefined })}`, { method: "POST" }),
  retirer: (codeOuTag) => request(`/retirer${query({ codeOuTag })}`, { method: "POST" }),
};

/** Libellé court « Service – Étagère B2 ». */
export const libelleEtagere = (e) => (e ? [e.service, e.code].filter(Boolean).join(" – ") : "");

/** Occupation « 12 / 40 » (capacité illimitée : « 12 / ∞ »). */
export const occupationTexte = (e) => (e ? `${e.occupation ?? 0} / ${e.capacite ?? "∞"}` : "—");

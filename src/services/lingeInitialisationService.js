import { lireErreur } from "./integrationService";
import { arsenalService } from "./arsenalService";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8082";

async function getJson(chemin, fallback) {
  const response = await fetch(`${API_URL}${chemin}`);
  if (!response.ok) throw new Error(await lireErreur(response, fallback));
  return response.json();
}

const liste = (data) => (Array.isArray(data) ? data : []);

/** États qu'un linge peut recevoir à l'initialisation (même liste que le backend). */
export const ETATS_INITIALISATION = ["STOCKE", "LIVRE", "SALE", "LAVE", "SECHE", "PLIE", "HORS_SERVICE"];

export const lingeInitialisationService = {
  getPage: ({ page = 0, size = 10, etat, categorie, search, nonInitialises } = {}) => {
    const params = new URLSearchParams({ page, size });
    if (etat) params.append("etat", etat);
    if (categorie) params.append("categorie", categorie);
    if (search) params.append("search", search);
    if (nonInitialises) params.append("nonInitialises", "true");
    return getJson(`/api/linges/paged?${params}`, "Erreur chargement des linges");
  },

  /** POST /api/linges/initialiser → { simulation, nbTraites, nbErreurs, traites[], erreurs[{linge, message}] } */
  initialiser: async ({ matriculeAgent, simulation, linges }) => {
    const response = await fetch(`${API_URL}/api/linges/initialiser`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matriculeAgent, simulation, linges }),
    });
    if (!response.ok) throw new Error(await lireErreur(response, "Erreur lors de l'initialisation"));
    return response.json();
  },

  getArsenaux: () => arsenalService.getAll().then(liste),
  getEmplacements: (arsenalId) => arsenalService.getEmplacements(arsenalId).then(liste),
  getChambres: () => getJson("/api/chambres", "Erreur chargement des chambres").then(liste),
  /** Tous les lits actifs, avec chambreId et chambreCode. */
  getLits: () => getJson("/api/lits", "Erreur chargement des lits").then(liste),
};

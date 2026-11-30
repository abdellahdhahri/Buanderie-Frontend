// ═══════════════════════════════════════════════════════════════════════════
// Écrans « à soi » (Réclamations, Historique collectes) : l'administrateur voit
// tout, les autres agents ne voient que les enregistrements qui les concernent.
// ═══════════════════════════════════════════════════════════════════════════
import { NAV_ITEMS } from "../constants/navigation";
import { isAdministrateur } from "./privileges";

const norm = (v) => (v == null || v === "" ? null : String(v).trim().toUpperCase());

export function voitTout(auth) {
  if (!auth) return false;
  if (auth.admin === true) return true;
  return isAdministrateur(Array.isArray(auth.privileges) ? auth.privileges : [], NAV_ITEMS);
}

/** Identifiants possibles de l'agent connecté (id personnel, matricule, badge). */
function identifiantsAgent(auth) {
  const a = auth?.agent || {};
  return {
    ids: new Set([a.id, a.personnelId, a.idPersonnel].map(norm).filter(Boolean)),
    codes: new Set([a.matricule, a.codeBarre, auth?.codeBarre].map(norm).filter(Boolean)),
  };
}

/** Garde les enregistrements de l'agent connecté (tous pour l'administrateur). */
export function filtrerParProprietaire(liste, auth, { ids = () => [], codes = () => [] } = {}) {
  if (!Array.isArray(liste)) return [];
  if (voitTout(auth)) return liste;
  const moi = identifiantsAgent(auth);
  if (!moi.ids.size && !moi.codes.size) return [];
  return liste.filter((r) =>
    ids(r).some((v) => norm(v) && moi.ids.has(norm(v))) ||
    codes(r).some((v) => norm(v) && moi.codes.has(norm(v)))
  );
}

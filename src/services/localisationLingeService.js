import { etagereService } from "./etagereService";
import { localiserLinge as localiserArsenal } from "./receptionArsenalService";

/**
 * Où est ce linge ? Combine l'étagère en buanderie et l'arsenal du service.
 * Renvoie { codeBarre, categorie, etat, service, serviceId, etagere, arsenal, introuvable }.
 * - etagere : résumé de l'étagère (id, code, service, occupation, capacite, statut) ou null
 * - arsenal : { arsenal, emplacement, arsenalID, arsenalEmplacementID } ou null
 */
export async function localiserLingeComplet(codeOuTag) {
  const code = String(codeOuTag || "").trim();
  if (!code) throw new Error("Code vide");

  const [buanderie, arsenal] = await Promise.allSettled([
    etagereService.localiser(code),
    localiserArsenal(code),
  ]);
  const b = buanderie.status === "fulfilled" ? buanderie.value : null;
  const a = arsenal.status === "fulfilled" ? arsenal.value : null;

  if (!b && !a) {
    const raison = buanderie.reason || arsenal.reason;
    const err = new Error(raison?.status === 404 || /introuvable|not found|non trouv/i.test(raison?.message || "")
      ? `Linge « ${code} » introuvable.`
      : (raison?.message || `Linge « ${code} » introuvable.`));
    err.introuvable = true;
    throw err;
  }

  return {
    codeBarre: b?.codeBarre || a?.codeBarre || code,
    lingeId: b?.lingeId ?? null,
    categorie: b?.categorie || a?.categorie || null,
    etat: b?.etat || a?.etat || null,
    serviceId: b?.serviceId ?? null,
    service: b?.service || null,
    etagere: b?.surEtagere ? (b.etagere || null) : null,
    arsenal: a?.localise
      ? { arsenal: a.arsenal, emplacement: a.emplacement, arsenalID: a.arsenalID, arsenalEmplacementID: a.arsenalEmplacementID }
      : null,
  };
}

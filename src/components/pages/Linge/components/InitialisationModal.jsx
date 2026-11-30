import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, BedDouble, CheckCircle2, ClipboardCheck, Play, SearchCheck, XCircle } from "lucide-react";
import { Modal, Button, FormField, SelectRecherche, Tabs, DataTable, Code } from "../../../kit";
import { EtatBadge } from "./EtatBadge";
import { ETATS_INITIALISATION, lingeInitialisationService as api } from "../../../../services/lingeInitialisationService";

/** Saisie de l'initialisation d'une sélection de linges : Vérifier (simulation) puis Valider. */
export function InitialisationModal({ linges = [], badgeAgent, onClose, onDone }) {
  const { t } = useTranslation();

  const [etat, setEtat] = useState("");
  const [arsenalId, setArsenalId] = useState("");
  const [emplacementId, setEmplacementId] = useState("");
  const [modeLivre, setModeLivre] = useState("lit");
  const [litId, setLitId] = useState("");
  const [chambreId, setChambreId] = useState("");

  const [arsenaux, setArsenaux] = useState([]);
  const [emplacements, setEmplacements] = useState([]);
  const [chambres, setChambres] = useState([]);
  const [lits, setLits] = useState([]);

  const [envoi, setEnvoi] = useState(null); // "simulation" | "validation" | null
  const [resultat, setResultat] = useState(null);
  const [erreur, setErreur] = useState("");

  const codes = useMemo(() => Object.fromEntries(linges.map((l) => [String(l.id), l.codebarre])), [linges]);

  // Référentiels chargés à la demande, une seule fois.
  const choisirEtat = (e) => {
    setEtat(e);
    if (e === "STOCKE" && !arsenaux.length) api.getArsenaux().then(setArsenaux).catch(() => setArsenaux([]));
    if (e === "LIVRE" && !chambres.length) {
      api.getChambres().then(setChambres).catch(() => setChambres([]));
      api.getLits().then(setLits).catch(() => setLits([]));
    }
  };

  const choisirArsenal = (id) => {
    setArsenalId(id);
    setEmplacementId("");
    setEmplacements([]);
    if (id) api.getEmplacements(id).then(setEmplacements).catch(() => setEmplacements([]));
  };

  // Une simulation n'est affichée que tant que la saisie n'a pas changé.
  const signature = JSON.stringify([etat, emplacementId, modeLivre, litId, chambreId]);
  const resultatVisible = resultat && (!resultat.simulation || resultat.signature === signature) ? resultat : null;

  const litChoisi = lits.find((l) => String(l.id) === String(litId));
  const nomLit = (id) => { const l = lits.find((x) => String(x.id) === String(id)); return l ? (l.code || `LIT-${l.id}`) : `#${id}`; };
  const nomChambre = (id) => { const c = chambres.find((x) => String(x.id) === String(id)); return c ? (c.code || `CH-${c.id}`) : `#${id}`; };
  const nomEmplacement = (id) => { const e = emplacements.find((x) => String(x.id) === String(id)); return e ? (e.nom || e.codeBarre || `#${e.id}`) : `#${id}`; };

  const saisieManquante = !etat
    ? t("linge.init.missing_state", "Choisissez l'état.")
    : etat === "STOCKE" && !emplacementId
      ? t("linge.init.missing_location", "Choisissez l'arsenal puis l'emplacement.")
      : etat === "LIVRE" && modeLivre === "lit" && !litId
        ? t("linge.init.missing_bed", "Choisissez le lit.")
        : etat === "LIVRE" && modeLivre === "chambre" && !chambreId
          ? t("linge.init.missing_room", "Choisissez la chambre.")
          : null;

  const valide = resultat && !resultat.simulation;
  const peutEnvoyer = linges.length > 0 && !saisieManquante && !envoi && !!badgeAgent && !valide;

  const element = (l) => ({
    lingeId: l.id,
    etat,
    arsenalEmplacementID: etat === "STOCKE" ? Number(emplacementId) : null,
    litId: etat === "LIVRE" && modeLivre === "lit" ? Number(litId) : null,
    chambreId: etat === "LIVRE" && modeLivre === "chambre" ? Number(chambreId) : null,
  });

  const envoyer = async (simulation) => {
    setEnvoi(simulation ? "simulation" : "validation");
    setErreur("");
    try {
      const res = await api.initialiser({ matriculeAgent: badgeAgent, simulation, linges: linges.map(element) });
      setResultat({ ...res, signature });
      if (!simulation) onDone?.();
    } catch (err) {
      setResultat(null);
      setErreur(err.message);
    } finally {
      setEnvoi(null);
    }
  };

  const nbTraites = resultatVisible?.nbTraites ?? resultatVisible?.traites?.length ?? 0;
  const nbErreurs = resultatVisible?.nbErreurs ?? resultatVisible?.erreurs?.length ?? 0;

  const colonnesResultat = {
    code: { label: t("common.code", "Code"), render: (r) => <Code>{r.codeBarre}</Code> },
    etat: {
      label: t("linge.init.state_change", "État avant → après"),
      render: (r) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {r.etatAvant ? <EtatBadge etat={r.etatAvant} /> : "—"}
          <ArrowRight size={14} />
          <EtatBadge etat={r.etatApres} />
        </span>
      ),
    },
    lit: { label: t("linge.init.bed", "Lit"), render: (r) => (r.litId != null ? nomLit(r.litId) : "—") },
    chambre: { label: t("linge.init.room", "Chambre"), render: (r) => (r.chambreId != null ? nomChambre(r.chambreId) : "—") },
    emplacement: { label: t("linge.init.location", "Emplacement"), render: (r) => (r.arsenalEmplacementID != null ? nomEmplacement(r.arsenalEmplacementID) : "—") },
  };

  const footer = valide ? (
    <Button onClick={onClose}>{t("common.close", "Fermer")}</Button>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose} disabled={!!envoi}>{t("common.cancel", "Annuler")}</Button>
      <Button variant="secondary" icon={<SearchCheck size={16} />} disabled={!peutEnvoyer} onClick={() => envoyer(true)}>
        {envoi === "simulation" ? t("common.loading", "Chargement…") : t("linge.init.check", "Vérifier")}
      </Button>
      <Button variant="success" icon={<Play size={16} />} disabled={!peutEnvoyer} onClick={() => envoyer(false)}>
        {envoi === "validation" ? t("common.saving", "Enregistrement…") : t("linge.init.validate", "Valider")}
      </Button>
    </>
  );

  return (
    <Modal
      open
      size="lg"
      icon={<ClipboardCheck size={20} />}
      title={t("linge.init.title", "Initialisation des linges")}
      subtitle={t("linge.init.selected", "{{count}} linge(s) sélectionné(s)", { count: linges.length })}
      onClose={envoi ? undefined : onClose}
      closeOnOverlay={!envoi}
      footer={footer}
    >
      <div className="lsa">
        {!valide && (
          <>
            <div className="kit-form-section">
              <strong>1 · {t("linge.init.step_state", "État de départ")}</strong>
              <small>{t("linge.init.step_state_hint", "L'état que prendront les linges sélectionnés")}</small>
            </div>
            <FormField label={t("linge.status", "État")} required>
              <select value={etat} onChange={(e) => choisirEtat(e.target.value)} disabled={!!envoi}>
                <option value="">{t("common.choose", "— Choisir —")}</option>
                {ETATS_INITIALISATION.map((e) => <option key={e} value={e}>{t(`linge_etat.${e}`, e)}</option>)}
              </select>
            </FormField>

            {etat === "STOCKE" && (
              <>
                <div className="kit-form-section">
                  <strong>2 · {t("linge.init.step_location", "Emplacement")}</strong>
                  <small>{t("linge.init.step_location_hint", "L'arsenal puis l'emplacement où le linge est rangé")}</small>
                </div>
                <FormField label={t("linge.init.arsenal", "Arsenal")} required>
                  <SelectRecherche value={arsenalId} onChange={(e) => choisirArsenal(e.target.value)} disabled={!!envoi}>
                    <option value="">{t("common.choose", "— Choisir —")}</option>
                    {arsenaux.map((a) => <option key={a.id} value={a.id}>{[a.code, a.nom].filter(Boolean).join(" · ") || `#${a.id}`}</option>)}
                  </SelectRecherche>
                </FormField>
                <FormField label={t("linge.init.location", "Emplacement")} required>
                  <SelectRecherche value={emplacementId} onChange={(e) => setEmplacementId(e.target.value)} disabled={!arsenalId || !!envoi}>
                    <option value="">{arsenalId ? t("common.choose", "— Choisir —") : t("linge.init.arsenal_first", "Choisissez d'abord l'arsenal")}</option>
                    {emplacements.map((e) => <option key={e.id} value={e.id}>{[e.numero, e.nom].filter((x) => x != null && x !== "").join(" · ") || e.codeBarre || `#${e.id}`}</option>)}
                  </SelectRecherche>
                </FormField>
              </>
            )}

            {etat === "LIVRE" && (
              <>
                <div className="kit-form-section">
                  <strong>2 · {t("linge.init.step_delivery", "Lieu de livraison")}</strong>
                  <small>{t("linge.init.step_delivery_hint", "Un lit (la chambre s'en déduit) ou une chambre seule")}</small>
                </div>
                <Tabs
                  value={modeLivre}
                  onChange={(m) => { setModeLivre(m); setLitId(""); setChambreId(""); }}
                  items={[
                    { value: "lit", icon: <BedDouble size={15} />, label: t("linge.init.bed", "Lit") },
                    { value: "chambre", label: t("linge.init.room_only", "Chambre seule") },
                  ]}
                />
                {modeLivre === "lit" ? (
                  <FormField
                    label={t("linge.init.bed", "Lit")}
                    required
                    hint={litChoisi && `${t("linge.init.room", "Chambre")} : ${litChoisi.chambreCode || nomChambre(litChoisi.chambreId)}`}
                  >
                    <SelectRecherche value={litId} onChange={(e) => setLitId(e.target.value)} disabled={!!envoi}>
                      <option value="">{t("common.choose", "— Choisir —")}</option>
                      {lits.map((l) => (
                        <option key={l.id} value={l.id}>{(l.code || `LIT-${l.id}`)}{l.chambreCode ? ` (${l.chambreCode})` : ""}</option>
                      ))}
                    </SelectRecherche>
                  </FormField>
                ) : (
                  <FormField label={t("linge.init.room", "Chambre")} required hint={t("linge.init.room_hint", "Linge non rattaché à un lit.")}>
                    <SelectRecherche value={chambreId} onChange={(e) => setChambreId(e.target.value)} disabled={!!envoi}>
                      <option value="">{t("common.choose", "— Choisir —")}</option>
                      {chambres.map((c) => <option key={c.id} value={c.id}>{c.code || `CH-${c.id}`}</option>)}
                    </SelectRecherche>
                  </FormField>
                )}
              </>
            )}

            {!badgeAgent && (
              <small className="kit-field-error">{t("linge.init.no_badge", "Aucun badge agent pour l'utilisateur connecté : l'historique exige l'agent.")}</small>
            )}
          </>
        )}

        {erreur && <small className="kit-field-error">{erreur}</small>}

        {resultatVisible && (
          <div className="lsa-result">
            <div className="lsa-result__hero">
              <span className={nbErreurs ? "is-warn" : "is-ok"}>
                {nbErreurs ? <XCircle size={30} /> : <CheckCircle2 size={30} />}
              </span>
              <div>
                <strong>
                  {resultatVisible.simulation
                    ? t("linge.init.simulation_done", "Vérification terminée")
                    : t("linge.init.done", "Initialisation terminée")}
                </strong>
                <small>
                  {resultatVisible.simulation
                    ? t("linge.init.simulation_hint", "Simulation : rien n'est enregistré.")
                    : t("linge.init.done_hint", "Les linges et leur historique sont enregistrés.")}
                </small>
              </div>
            </div>
            <div className="lsa-result__grid">
              <div className="kit-seg" style={{ "--z": "#10b981" }}>
                <span><i />{resultatVisible.simulation ? t("linge.init.would_process", "À initialiser") : t("linge.init.processed", "Initialisés")}</span>
                <strong>{nbTraites}</strong>
              </div>
              <div className="kit-seg" style={{ "--z": "#ef4444" }}><span><i />{t("linge.init.errors", "Erreurs")}</span><strong>{nbErreurs}</strong></div>
            </div>
            {resultatVisible.traites?.length > 0 && (
              <div className="lsa-table">
                <DataTable columns={colonnesResultat} rows={resultatVisible.traites} rowKey={(r) => r.lingeId} />
              </div>
            )}
            {resultatVisible.erreurs?.length > 0 && (
              <div className="lsa-table">
                <DataTable
                  columns={{
                    code: { label: t("common.code", "Code"), render: (e) => <Code>{codes[String(e.linge)] || e.linge}</Code> },
                    message: { label: t("common.error", "Erreur"), render: (e) => <span style={{ color: "#dc2626", fontWeight: 600 }}>{e.message}</span> },
                  }}
                  rows={resultatVisible.erreurs}
                  rowKey={(e) => String(e.linge)}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

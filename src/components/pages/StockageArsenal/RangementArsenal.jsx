import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAuth } from "../../../constants/AuthContext";
import { ArrowLeft, ArrowRight, ChevronRight, CircleCheck, Pencil, RefreshCw, ScanBarcode, TriangleAlert, User, Warehouse, X } from "lucide-react";
import ScanInput from "../../utils/shared/ScanInput";
import { formatDateTime } from "../../../utils/appSettings";
import {
  emplacementParam,
  fetchEmplacements,
  fetchLingesARanger,
  fetchRemisesAgent,
  findEmplacementByCode,
  rangerLinge,
  rangerTout,
} from "../../../services/receptionArsenalService";
import { CategoryChips, EmptyState, Loading, ScanZone, ShelfGrid } from "./arsenalUi";
import { accentOf, shelfLabel } from "./arsenalUtils";
import { EtapesCollecte } from "../Collecte/shared/CollecteRc";

/**
 * Réception en office propre :
 * 1. badge de l'agent → ses remises
 * 2. choix d'une remise → linges attendus (chargés en arrière-plan)
 * 3. scan de tous les linges : on enregistre seulement les codes
 * 4. « Terminer le scan » → comparaison avec la liste attendue (conformes, incorrects, manquants)
 * 5. rangement dans l'étagère : envoi au serveur, puis retour au départ (scan du badge)
 */
const ORDER = ["agent", "remises", "scan", "comparaison", "rangement"];

const norm = (code) => String(code ?? "").trim().toUpperCase();

export default function RangementArsenal({ arsenaux = [], loadingArsenaux = false }) {
  const { t } = useTranslation();
  const { verifierHabilitation } = useAuth();

  const [step, setStep] = useState("agent");
  const [scanValue, setScanValue] = useState("");
  const [busy, setBusy] = useState(false);

  const [agent, setAgent] = useState(null); // { badge, nom, remises }
  const [remise, setRemise] = useState(null);
  const [attendus, setAttendus] = useState([]); // [{ codeBarre, designation, categorie }]
  const [scannes, setScannes] = useState([]); // codes scannés, dans l'ordre
  const [dernier, setDernier] = useState(null); // { ok, message }

  const [arsenal, setArsenal] = useState(null);
  const [emplacements, setEmplacements] = useState([]);
  const [etagere, setEtagere] = useState(null);

  /* ── 1. Badge ─────────────────────────────────────────────────────── */

  const loadRemises = async (badge) => {
    const code = String(badge || "").trim();
    if (!code) return;
    setBusy(true);
    try {
      const data = await fetchRemisesAgent(code);
      setAgent({ badge: code, nom: data.agentNom, remises: data.remises || [] });
      setStep("remises");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const clearRemise = () => {
    setRemise(null);
    setAttendus([]);
    setScannes([]);
    setDernier(null);
  };

  const backToRemises = () => {
    clearRemise();
    if (agent) loadRemises(agent.badge);
  };

  const changerAgent = () => {
    clearRemise();
    setAgent(null);
    setStep("agent");
  };

  /* ── 2. Remise ────────────────────────────────────────────────────── */

  const selectRemise = async (r) => {
    setBusy(true);
    try {
      const data = await fetchLingesARanger(r.remiseLingeId);
      clearRemise();
      setRemise(r);
      setAttendus(data?.linges || []);
      setStep("scan");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  /* ── 3. Scan : on enregistre seulement les codes ──────────────────── */

  const handleScan = (code) => {
    const valeur = String(code).trim();
    if (!valeur) return;
    if (scannes.some((c) => norm(c) === norm(valeur))) {
      setDernier({ ok: false, message: t("stockageArsenal.already_scanned", { code: valeur }) });
      return;
    }
    setScannes((list) => [valeur, ...list]);
    setDernier({ ok: true, message: t("stockageArsenal.scanned_one", { code: valeur }) });
  };

  const retirerScan = (code) => setScannes((list) => list.filter((c) => c !== code));

  /* ── 4. Comparaison ───────────────────────────────────────────────── */

  const codesScannes = new Set(scannes.map(norm));
  const codesAttendus = new Set(attendus.map((l) => norm(l.codeBarre)));
  const conformes = attendus.filter((l) => codesScannes.has(norm(l.codeBarre)));
  const manquants = attendus.filter((l) => !codesScannes.has(norm(l.codeBarre)));
  const incorrects = scannes.filter((c) => !codesAttendus.has(norm(c)));

  /* ── 5. Rangement ─────────────────────────────────────────────────── */

  const choisirArsenal = (a) => {
    setArsenal(a);
    setEtagere(null);
    setEmplacements([]);
    fetchEmplacements(a.id).then(setEmplacements).catch((e) => toast.error(e.message));
  };

  const goRangement = () => {
    if (!arsenal && arsenaux.length === 1) choisirArsenal(arsenaux[0]);
    setStep("rangement");
  };

  const handleShelfScan = (code) => {
    const emp = findEmplacementByCode(emplacements, code);
    if (emp) setEtagere(emp);
    else toast.error(t("stockageArsenal.unknown_shelf", { code }));
  };

  const validerRangement = async () => {
    verifierHabilitation("stockage");
    setBusy(true);
    const params = { arsenalID: arsenal.id, emplacement: emplacementParam(etagere), badgeAgent: agent.badge };
    const erreurs = [];
    let ranges = 0;

    if (manquants.length === 0) {
      // Tous les linges attendus sont là : un seul appel
      try {
        const res = await rangerTout(remise.remiseLingeId, { ...params, quantiteComptee: attendus.length });
        ranges = res?.nbRanges ?? attendus.length;
      } catch (e) {
        erreurs.push({ code: "", message: e.message });
      }
    } else {
      for (const l of conformes) {
        try {
          await rangerLinge(remise.remiseLingeId, { ...params, codeLinge: l.codeBarre });
          ranges += 1;
        } catch (e) {
          erreurs.push({ code: l.codeBarre, message: e.message });
        }
      }
    }

    // Linges incorrects : le serveur les refuse et signale l'écart à la buanderie
    for (const code of incorrects) {
      try {
        await rangerLinge(remise.remiseLingeId, { ...params, codeLinge: code });
      } catch (e) {
        erreurs.push({ code, message: e.message });
      }
    }

    if (ranges > 0) toast.success(t("stockageArsenal.n_stored", { count: ranges, shelf: shelfLabel(etagere) }));
    erreurs.forEach((e) => toast.error(e.message));
    setBusy(false);

    // Retour au départ : scan du badge du prochain agent
    changerAgent();
  };

  /* ── Rendu ────────────────────────────────────────────────────────── */

  const at = ORDER.indexOf(step);

  const ligneLinge = (l, extraClass = "") => (
    <div key={l.lingeId ?? l.codeBarre} className={`sa-list__row ${extraClass}`} style={{ "--c": accentOf(l.categorie) }}>
      <i className="sa-dot" />
      <code>{l.codeBarre}</code>
      <span>{l.designation || ""}</span>
      <em>{t(`categories.${l.categorie}`, l.categorie)}</em>
    </div>
  );

  return (
    <div className="sa-flow">
      <EtapesCollecte
        etapes={[
          t("stockageArsenal.steps.agent"),
          t("stockageArsenal.steps.remises"),
          t("stockageArsenal.steps.scan"),
          t("stockageArsenal.steps.comparaison"),
          t("stockageArsenal.steps.etagere"),
        ]}
        faites={[at > 0, at > 1, at > 2, at > 3, false]}
        label={t("stockageArsenal.steps.label")}
      />

      {agent && (
        <div className="sa-ctx">
          <button type="button" className="sa-ctx__btn" onClick={changerAgent} title={t("stockageArsenal.change_agent")}>
            <User size={13} /> {agent.nom} · {agent.badge} <Pencil size={12} />
          </button>
          {remise && <span className="sa-ctx__btn">{remise.numeroLivraison}</span>}
        </div>
      )}

      <section className="sa-stage">
        {/* 1. Badge */}
        {step === "agent" && (
          <>
            <h2 className="sa-stage__title">{t("stockageArsenal.agent_title")}</h2>
            <ScanZone>
              <ScanInput
                placeholder={t("stockageArsenal.scan_badge_placeholder")}
                value={scanValue}
                onChange={setScanValue}
                onSubmit={loadRemises}
                borderColor="#0794a4"
                disabled={busy}
              />
            </ScanZone>
            {busy && <Loading />}
          </>
        )}

        {/* 2. Remises */}
        {step === "remises" && agent && (
          <>
            <h2 className="sa-stage__title">{t("stockageArsenal.remises_of", { agent: agent.nom })}</h2>
            {busy ? (
              <Loading />
            ) : agent.remises.length === 0 ? (
              <EmptyState art="done" title={t("stockageArsenal.no_remises_to_receive")} />
            ) : (
              <div className="sa-rows">
                {agent.remises.map((r) => (
                  <button key={r.remiseLingeId} type="button" className="sa-row" onClick={() => selectRemise(r)}>
                    <span className="sa-row__main">
                      <strong>{r.numeroLivraison}</strong>
                      <small>{formatDateTime(r.dateLivraison)}</small>
                    </span>
                    <span className="sa-row__cats">
                      <CategoryChips counts={r.parCategorie} size="sm" />
                    </span>
                    <span className="sa-row__count">
                      <strong>{r.totalARanger}</strong>
                      <small>{t("stockageArsenal.to_store")}</small>
                    </span>
                    <ChevronRight size={18} className="sa-row__go" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* 3. Scan de tous les linges */}
        {step === "scan" && remise && (
          <>
            <div className="sa-stage__head">
              <h2 className="sa-stage__title" style={{ flex: 1 }}>{t("stockageArsenal.scan_all_title", { numero: remise.numeroLivraison })}</h2>
              <strong className="sa-scorebox">{t("stockageArsenal.scanned_count", { count: scannes.length, total: attendus.length })}</strong>
            </div>

            <ScanZone>
              <ScanInput
                placeholder={t("stockageArsenal.scan_linge_placeholder")}
                value={scanValue}
                onChange={setScanValue}
                onSubmit={handleScan}
                borderColor={dernier && !dernier.ok ? "#e03131" : "#0794a4"}
              />
            </ScanZone>
            {dernier && (
              <div className={dernier.ok ? "sa-okbox" : "sa-error sa-error--scan"} role={dernier.ok ? "status" : "alert"}>
                {dernier.ok ? <CircleCheck size={18} /> : <TriangleAlert size={18} />}
                <span>{dernier.message}</span>
              </div>
            )}

            <div className="sa-subhead" style={{ marginTop: 16 }}>
              {t("stockageArsenal.scanned_linges")} <span className="sa-count">{scannes.length}</span>
            </div>
            {scannes.length === 0 ? (
              <p className="sa-hint">{t("stockageArsenal.journal_empty")}</p>
            ) : (
              <div className="sa-list">
                {scannes.map((code) => (
                  <div key={code} className="sa-list__row">
                    <ScanBarcode size={14} />
                    <code>{code}</code>
                    <span />
                    <button type="button" className="sa-link sa-link--danger" onClick={() => retirerScan(code)} title={t("stockageArsenal.remove_scan")}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="sa-stage__foot">
              <button type="button" className="sa-btn sa-btn--ghost" onClick={backToRemises}>
                <ArrowLeft size={16} /> {t("stockageArsenal.back_to_remises")}
              </button>
              <button type="button" className="sa-btn sa-btn--primary" onClick={() => setStep("comparaison")} disabled={scannes.length === 0}>
                <CircleCheck size={16} /> {t("stockageArsenal.finish_scan")}
              </button>
            </div>
          </>
        )}

        {/* 4. Comparaison */}
        {step === "comparaison" && remise && (
          <>
            <h2 className="sa-stage__title">{t("stockageArsenal.comparison_title", { numero: remise.numeroLivraison })}</h2>

            <div className="sa-compare">
              <div className="sa-compare__cell is-ok"><strong>{conformes.length}</strong><small>{t("stockageArsenal.cmp_ok")}</small></div>
              <div className="sa-compare__cell is-ko"><strong>{incorrects.length}</strong><small>{t("stockageArsenal.cmp_incorrect")}</small></div>
              <div className="sa-compare__cell is-warn"><strong>{manquants.length}</strong><small>{t("stockageArsenal.cmp_missing")}</small></div>
            </div>

            {incorrects.length > 0 && (
              <>
                <div className="sa-subhead" style={{ marginTop: 16 }}>{t("stockageArsenal.incorrect_title")}</div>
                {incorrects.map((code) => (
                  <div key={code} className="sa-error sa-error--scan">
                    <TriangleAlert size={18} />
                    <span>{t("stockageArsenal.linge_incorrect", { code, numero: remise.numeroLivraison })}</span>
                  </div>
                ))}
              </>
            )}

            {manquants.length > 0 && (
              <div className="sa-warnbox">
                <div className="sa-warnbox__head">
                  <TriangleAlert size={18} /> <strong>{t("stockageArsenal.n_not_received", { count: manquants.length })}</strong>
                </div>
                <div className="sa-list" style={{ marginTop: 8 }}>{manquants.map((l) => ligneLinge(l))}</div>
              </div>
            )}

            {conformes.length > 0 && (
              <>
                <div className="sa-subhead" style={{ marginTop: 16 }}>
                  {t("stockageArsenal.cmp_ok")} <span className="sa-count">{conformes.length}</span>
                </div>
                <div className="sa-list">{conformes.map((l) => ligneLinge(l, "is-recu"))}</div>
              </>
            )}

            <div className="sa-stage__foot">
              <button type="button" className="sa-btn sa-btn--ghost" onClick={() => setStep("scan")}>
                <ArrowLeft size={16} /> {t("stockageArsenal.back_to_scan")}
              </button>
              <button type="button" className="sa-btn sa-btn--primary" onClick={goRangement} disabled={conformes.length === 0}>
                {t("stockageArsenal.next_storing")} <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}

        {/* 5. Rangement */}
        {step === "rangement" && remise && (
          <>
            <h2 className="sa-stage__title">{t("stockageArsenal.storing_title")}</h2>

            <div className="sa-subhead" style={{ marginTop: 14 }}>{t("stockageArsenal.arsenal")}</div>
            {loadingArsenaux ? (
              <Loading />
            ) : arsenaux.length === 0 ? (
              <EmptyState title={t("stockageArsenal.no_arsenals")} />
            ) : (
              <div className="sa-picks">
                {arsenaux.map((a) => (
                  <button key={a.id} type="button" className={`sa-pick ${arsenal?.id === a.id ? "is-active" : ""}`} onClick={() => choisirArsenal(a)}>
                    <span className="sa-pick__icon"><Warehouse size={20} /></span>
                    <span className="sa-pick__name">{a.designation}</span>
                  </button>
                ))}
              </div>
            )}

            {arsenal && (
              <>
                <div className="sa-subhead" style={{ marginTop: 14 }}>{t("stockageArsenal.shelf_title")}</div>
                <ScanZone>
                  <ScanInput
                    placeholder={t("stockageArsenal.scan_shelf_placeholder")}
                    value={scanValue}
                    onChange={setScanValue}
                    onSubmit={handleShelfScan}
                    borderColor="#0794a4"
                    disabled={busy}
                  />
                </ScanZone>
                <ShelfGrid emplacements={emplacements} activeId={etagere?.id} onSelect={setEtagere} />
              </>
            )}

            <div className="sa-stage__foot is-sticky">
              <button type="button" className="sa-btn sa-btn--ghost" onClick={() => setStep("comparaison")} disabled={busy}>
                <ArrowLeft size={16} /> {t("stockageArsenal.back_to_comparison")}
              </button>
              <button type="button" className="sa-btn sa-btn--primary" onClick={validerRangement} disabled={!etagere || busy}>
                {busy ? <RefreshCw size={16} className="animate-spin" /> : <CircleCheck size={16} />}
                {etagere
                  ? t("stockageArsenal.validate_into", { count: conformes.length, shelf: shelfLabel(etagere) })
                  : t("stockageArsenal.choose_shelf_first")}
              </button>
            </div>
          </>
        )}

      </section>
    </div>
  );
}

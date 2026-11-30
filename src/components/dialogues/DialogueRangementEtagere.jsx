import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Archive, CircleCheck, ScanLine, ShieldAlert, SkipForward, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../constants/AuthContext";
import { etagereService, estErreurService, libelleEtagere, occupationTexte } from "../../services/etagereService";
import { accentOf } from "../pages/StockageArsenal/arsenalUtils";
import ScanInput from "../utils/shared/ScanInput";
import { Modal, Button } from "../kit";
import "./DialogueRangementService.css";

/**
 * Rangement d'un linge plié sur une étagère de la buanderie (étape facultative).
 * - Confirmer : range sur l'étagère suggérée (appel ranger sans code étagère).
 * - Autre étagère : scan du code-barres de l'étagère choisie.
 * - Mauvais service : alerte ; « Forcer » réservé au responsable.
 * - Ignorer / scan du linge suivant : rien n'est bloqué.
 */
export default function DialogueRangementEtagere({ item, agent, onClose, onModeScanChange }) {
  const { t } = useTranslation();
  const { auth, admin } = useAuth();
  const responsable = admin || auth?.privileges?.some((p) => p === "ADMIN" || p === "ALL");

  const code = item?.codeBarre || item?.codeSuivi;
  const matriculeAgent = agent?.codeBarre || agent?.matricule;

  const [suggestion, setSuggestion] = useState({ code: null, data: null, error: null });
  const [modeScan, setModeScan] = useState(false);
  const [scanValue, setScanValue] = useState("");
  const [busy, setBusy] = useState(false);
  // Échec du rangement : { message, codeBarreEtagere, forcable }
  const [echec, setEchec] = useState(null);

  const chargement = suggestion.code !== code;
  const proposee = chargement ? null : suggestion.data?.suggestion;
  const messageSuggestion = chargement ? null : (suggestion.error || suggestion.data?.message);

  useEffect(() => {
    if (!code) return undefined;
    let actif = true;
    etagereService.suggerer(code)
      .then((data) => actif && setSuggestion({ code, data, error: null }))
      .catch((e) => actif && setSuggestion({ code, data: null, error: e.message }));
    return () => { actif = false; };
  }, [code]);

  // Le scan principal de la page est suspendu pendant la saisie du code étagère
  useEffect(() => {
    onModeScanChange?.(modeScan);
    return () => onModeScanChange?.(false);
  }, [modeScan, onModeScanChange]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const ranger = async (codeBarreEtagere, forcer = false) => {
    if (!matriculeAgent) {
      toast.warning(t("etageres.agent_required", "Agent requis pour ranger le linge."));
      return;
    }
    setBusy(true);
    setEchec(null);
    try {
      const res = await etagereService.ranger({ codeOuTag: code, matriculeAgent, codeBarreEtagere, forcer });
      toast.success(t("etageres.stored", "Linge rangé"), {
        description: `${code} → ${libelleEtagere(res?.etagere) || codeBarreEtagere || ""}`,
      });
      onClose();
    } catch (e) {
      setEchec({ message: e.message, codeBarreEtagere, forcable: estErreurService(e.message) });
    } finally {
      setBusy(false);
    }
  };

  const onScanEtagere = (valeur) => {
    setScanValue("");
    const c = String(valeur || "").trim();
    if (c) ranger(c);
  };

  if (!item) return null;
  const categorie = item.categorie;

  return (
    <Modal
      size="sm"
      icon={<Archive size={22} />}
      title={t("etageres.store_title", "Rangement sur étagère")}
      subtitle={t("etageres.store_optional", "Étape facultative : scannez le linge suivant pour continuer")}
      onClose={busy ? undefined : onClose}
      closeOnOverlay={false}
      className="drs"
      footer={(
        <>
          <Button variant="secondary" icon={<SkipForward size={16} />} onClick={onClose} disabled={busy}>
            {t("etageres.skip", "Ignorer")}
          </Button>
          {!modeScan && (
            <Button variant="secondary" icon={<ScanLine size={16} />} onClick={() => { setEchec(null); setModeScan(true); }} disabled={busy}>
              {t("etageres.other_shelf", "Autre étagère")}
            </Button>
          )}
          {!modeScan && (
            <Button icon={<CircleCheck size={16} />} onClick={() => ranger(undefined)} disabled={busy || chargement || !proposee}>
              {busy ? "…" : t("common.confirm", "Confirmer")}
            </Button>
          )}
        </>
      )}
    >
      <div className="drs-body" data-modal={modeScan ? "true" : undefined}>
        <div className="drs-shelf">
          <span className="drs-shelf__icon"><Archive size={22} /></span>
          <div>
            <small>{t("etageres.store_on", "Ranger sur")}</small>
            <strong>
              {chargement ? "…" : proposee ? libelleEtagere(proposee) : t("etageres.no_suggestion", "Aucune étagère proposée")}
            </strong>
            {proposee && (
              <small style={{ display: "block", marginTop: 2 }}>
                {t("etageres.occupation", "Occupation")} : {occupationTexte(proposee)}
              </small>
            )}
          </div>
        </div>

        {!chargement && !proposee && messageSuggestion && (
          <div className="kit-alert kit-alert--warning" role="status" style={alertStyle("#d97706")}>
            <TriangleAlert size={16} /> <span>{messageSuggestion}</span>
          </div>
        )}

        {modeScan && (
          <div style={{ margin: "12px 0" }}>
            <ScanInput
              placeholder={t("etageres.scan_shelf", "Scannez le code-barres de l'étagère")}
              value={scanValue}
              onChange={setScanValue}
              onSubmit={onScanEtagere}
              borderColor="#0794a4"
              keepFocus
              disabled={busy}
            />
            <button type="button" className="rc-btn" style={{ marginTop: 8 }} onClick={() => { setModeScan(false); setEchec(null); }}>
              {t("etageres.back_to_suggestion", "Revenir à la suggestion")}
            </button>
          </div>
        )}

        {echec && (
          <div role="alert" style={alertStyle("#dc2626")}>
            <ShieldAlert size={16} style={{ flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{echec.message}</span>
            {echec.forcable && responsable && (
              <Button variant="danger" onClick={() => ranger(echec.codeBarreEtagere, true)} disabled={busy}>
                {t("etageres.force", "Forcer")}
              </Button>
            )}
          </div>
        )}
        {echec?.forcable && !responsable && (
          <small className="kit-hint">{t("etageres.force_reserved", "Le forçage est réservé au responsable.")}</small>
        )}

        <dl className="drs-info">
          <div>
            <dt>{t("dialogue_pliage.code", "Code")}</dt>
            <dd><code>{code || "—"}</code></dd>
          </div>
          <div>
            <dt>{t("dialogue_pliage.category", "Catégorie")}</dt>
            <dd>
              {categorie ? (
                <span className="drs-cat" style={{ "--c": accentOf(categorie) }}>
                  <i aria-hidden="true" />{t(`categories.${categorie}`, categorie)}
                </span>
              ) : "—"}
            </dd>
          </div>
        </dl>
      </div>
    </Modal>
  );
}

const alertStyle = (c) => ({
  display: "flex", alignItems: "center", gap: 8, margin: "10px 0", padding: "10px 12px",
  borderRadius: 10, border: `1px solid ${c}55`, background: `${c}12`, color: c, fontSize: 13, fontWeight: 600,
});

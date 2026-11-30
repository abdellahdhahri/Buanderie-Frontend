import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Archive, History, Pencil, Warehouse } from "lucide-react";
import { chargerEmplacementLinge } from "../../../../services/lingeService";
import { localiserLingeComplet } from "../../../../services/localisationLingeService";
import { STATUT_VARIANT, libelleEtagere, occupationTexte } from "../../../../services/etagereService";
import { getCategorieMeta } from "../../../../constants/categoriesLinge";
import { formatDateTime } from "../../../../utils/appSettings";
import { Modal, Button, KpiTiles, DetailCard, DetailGrid, InfoList, Badge } from "../../../kit";
import { EtatBadge } from "./EtatBadge";

export function LingeDetailModal({ linge, onClose, onEdit, getServiceName, getPorteurName }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [charge, setCharge] = useState({ linge: null, emplacement: null });
  const emplacement = charge.linge === linge ? charge.emplacement : null;
  // Stockage : étagère en buanderie + arsenal du service
  const [stock, setStock] = useState({ linge: null, data: null, error: null });
  const stockage = stock.linge === linge ? stock : null;

  useEffect(() => {
    if (!linge) return undefined;
    let actif = true;
    chargerEmplacementLinge(linge).then((e) => actif && setCharge({ linge, emplacement: e }));
    const code = linge.codebarre || linge.codeBarre || linge.rfidTag;
    if (code) {
      localiserLingeComplet(code)
        .then((data) => actif && setStock({ linge, data, error: null }))
        .catch((e) => actif && setStock({ linge, data: null, error: e.message }));
    }
    return () => { actif = false; };
  }, [linge]);

  const ouvrir = (url) => { onClose(); navigate(url); };

  if (!linge) return null;
  const { Icon: CatIcon, accent } = getCategorieMeta(linge.categorie);
  const porteur = linge.porteurNom || (linge.porteurId ? getPorteurName(linge.porteurId) : null);

  return (
    <Modal
      size="lg"
      icon={<CatIcon size={20} color={accent} />}
      title={`${t("linge.details")} · ${linge.codebarre}`}
      subtitle={`#${linge.id}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>{t("common.close")}</Button>
          <Button variant="secondary" icon={<History size={16} />} onClick={() => ouvrir(`/tracking?code=${encodeURIComponent(linge.codebarre)}`)}>
            {t("bacs.history", "Historique")}
          </Button>
          <Button icon={<Pencil size={16} />} onClick={() => onEdit(linge)}>{t("common.edit")}</Button>
        </>
      )}
    >
      <div className="kit-chips" style={{ marginBottom: 14 }}>
        <EtatBadge etat={linge.etat} />
        <span className="kit-chip" style={{ color: accent }}><CatIcon size={12} /> {t(`categories.${linge.categorie}`, linge.categorie)}</span>
      </div>
      <KpiTiles items={[
        { label: t("linge.weight"), value: linge.poids != null ? `${linge.poids} kg` : "—", tone: "blue" },
        { label: t("linge.life_cycles"), value: linge.dureVie ?? "—", tone: "green" },
      ]} />
      <DetailGrid>
        <DetailCard title={t("linge.sections.identification", "Identification")}>
          <InfoList items={[
            { label: t("linge.tracking_code"), value: linge.codebarre },
            { label: "RFID", value: linge.rfidTag || null },
            linge.source && { label: t("linge.source", "Source"), value: linge.source === "EXTERNE" ? t("integration.imported", "Importé") : linge.source },
          ].filter(Boolean)} />
        </DetailCard>
        <DetailCard title={t("linge.sections.characteristics", "Caractéristiques")}>
          <InfoList items={[
            { label: t("linge.category"), value: t(`categories.${linge.categorie}`, linge.categorie) },
            { label: t("linge.life_cycles"), value: linge.dureVie ? `${linge.dureVie} ${t("common.cycles")}` : null },
            linge.typeCollecte && { label: t("linge.collection_type"), value: linge.typeCollecte },
          ].filter(Boolean)} />
        </DetailCard>
        <DetailCard title={t("linge.sections.assignment", "Affectation")}>
          <InfoList items={[
            { label: t("linge.service"), value: getServiceName(linge.serviceId) },
            porteur && { label: t("linge.carrier"), value: porteur },
            { label: t("linge.room", "Chambre"), value: emplacement === null ? "…" : (emplacement.chambre ? (emplacement.chambre.code || `#${emplacement.chambre.id}`) : null) },
            { label: t("linge.bed", "Lit"), value: emplacement === null ? "…" : (emplacement.lit ? (emplacement.lit.code || emplacement.lit.reference || `#${emplacement.lit.id}`) : null) },
          ].filter(Boolean)} />
        </DetailCard>
        <DetailCard title={t("linge.sections.tracking", "Suivi")}>
          <InfoList items={[
            { label: t("common.creation_date"), value: linge.dateCreation ? formatDateTime(linge.dateCreation) : null },
            linge.dateSynchro && { label: t("linge.sync_date", "Dernière synchronisation"), value: formatDateTime(linge.dateSynchro) },
          ].filter(Boolean)} />
        </DetailCard>
      </DetailGrid>
      <BlocStockage stockage={stockage} t={t} onOuvrir={ouvrir} />
      {linge.observations && (
        <DetailCard title={t("linge.observations")}>
          <p className="avd-text">{linge.observations}</p>
        </DetailCard>
      )}
    </Modal>
  );
}

/** Où est le linge : étagère de la buanderie (avec accès au contenu) et arsenal du service. */
function BlocStockage({ stockage, t, onOuvrir }) {
  const chargement = !stockage;
  const data = stockage?.data;
  const etagere = data?.etagere;
  const arsenal = data?.arsenal;
  const nulle = t("linge.storage.none", "Non rangé");

  return (
    <DetailGrid>
      <DetailCard
        title={t("linge.storage.shelf", "Étagère (buanderie)")}
        icon={<Archive size={15} />}
        actions={etagere && (
          <Button variant="secondary" onClick={() => onOuvrir(`/etageres?etagere=${etagere.id}`)}>
            {t("linge.storage.see_content", "Voir le contenu")}
          </Button>
        )}
      >
        <InfoList items={[
          { label: t("linge.storage.location", "Emplacement"), value: chargement ? "…" : (etagere ? libelleEtagere(etagere) : (stockage?.error || nulle)) },
          etagere && { label: t("etageres.occupation_capacity", "Occupation / capacité"), value: occupationTexte(etagere) },
          etagere && {
            label: t("common.status", "Statut"),
            value: <Badge variant={STATUT_VARIANT[etagere.statut] || "secondary"}>{t(`etageres.status.${etagere.statut}`, etagere.statut)}</Badge>,
          },
          etagere?.codeBarre && { label: t("etageres.barcode", "Code-barres"), value: etagere.codeBarre },
        ].filter(Boolean)} />
      </DetailCard>
      <DetailCard title={t("linge.storage.arsenal", "Arsenal (service)")} icon={<Warehouse size={15} />}>
        <InfoList items={[
          { label: t("stockageArsenal.arsenal", "Arsenal"), value: chargement ? "…" : (arsenal?.arsenal || (arsenal ? `#${arsenal.arsenalID}` : nulle)) },
          arsenal && { label: t("stockageArsenal.shelf", "Emplacement"), value: arsenal.emplacement },
          data?.etat && { label: t("linge.state", "État"), value: t(`linge_etat.${data.etat}`, data.etat) },
        ].filter(Boolean)} />
      </DetailCard>
    </DetailGrid>
  );
}

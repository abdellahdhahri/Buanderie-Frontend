import React, { useCallback, useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardCheck, ClipboardX, List, RefreshCw } from "lucide-react";
import {
  Page, ActionBar, ActionButton, FilterPanel, FilterRow, FilterField, FilterSelect, FilterText, ExportStack,
  DataTable, ListSection, Pagination, Code, Badge, useRowSelection,
} from "../../kit";
import { LingeContext } from "../../../contextes/LingeContext";
import { useAuth } from "../../../constants/AuthContext";
import { getSetting } from "../../../utils/appSettings";
import { EtatBadge } from "./components/EtatBadge";
import { InitialisationModal } from "./components/InitialisationModal";
import { ETAT_OPTIONS } from "./lingeConstants";
import { lingeInitialisationService as api } from "../../../services/lingeInitialisationService";

const FILTRES_VIDES = { etat: "", categorie: "", search: "", nonInitialises: true };
const PAGE_VIDE = { content: [], totalPages: 0, totalElements: 0, number: 0 };
const versFiltre = (v) => (v === "all" ? "" : v);
const versSelect = (v) => (v === "" || v == null ? "all" : String(v));

export default function InitialisationLinges() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { categories = [] } = useContext(LingeContext);
  const { agent, auth } = useAuth();
  const badgeAgent = agent?.codeBarre || auth?.codeBarre || agent?.matricule || "";
  const pageSize = Number(getSetting("display.pageSize")) || 10;

  const [filtres, setFiltres] = useState(() => ({
    ...FILTRES_VIDES,
    nonInitialises: searchParams.get("nonInitialises") !== "false",
  }));
  const [donnees, setDonnees] = useState(PAGE_VIDE);
  const [page, setPage] = useState(0);
  const [chargement, setChargement] = useState(false);
  const [erreurListe, setErreurListe] = useState("");
  const [aInitialiser, setAInitialiser] = useState(null);

  const linges = donnees.content || [];
  const sel = useRowSelection(linges);

  const charger = useCallback(async (p) => {
    setChargement(true);
    setErreurListe("");
    try {
      const data = await api.getPage({ page: p, size: pageSize, ...filtres });
      setDonnees(data || PAGE_VIDE);
      setPage(data?.number || 0);
    } catch (err) {
      setDonnees(PAGE_VIDE);
      setErreurListe(err.message);
    } finally {
      setChargement(false);
    }
  }, [filtres, pageSize]);

  useEffect(() => { charger(0); }, [charger]);

  const setFiltre = (k) => (v) => setFiltres((f) => ({ ...f, [k]: versFiltre(v) }));

  const colonnes = {
    code: { label: t("common.code", "Code"), render: (l) => <Code>{l.codebarre}</Code> },
    designation: { label: t("linge.designation", "Désignation"), render: (l) => l.designation || "—" },
    categorie: {
      label: t("linge.category", "Catégorie"),
      render: (l) => (l.categorie ? t(`categories.${l.categorie}`, l.categorie) : "—"),
    },
    poids: {
      label: t("linge.weight", "Poids"), align: "right",
      render: (l) => (l.poids != null ? `${l.poids} kg` : "—"),
    },
    etat: { label: t("linge.status", "État"), render: (l) => (l.etat ? <EtatBadge etat={l.etat} /> : "—") },
    service: { label: t("linge.service", "Service"), render: (l) => l.serviceCode || l.serviceNom || "—" },
    bac: { label: t("linge.init.bac", "Bac"), render: (l) => (l.bacCode ? <Badge variant="danger">{l.bacCode}</Badge> : "—") },
  };

  return (
    <Page>
      <ActionBar>
        <ActionButton
          icon={ClipboardCheck}
          label={t("linge.init.button", "Initialiser")}
          variant="etat-accepter"
          disabled={!sel.count}
          onClick={() => setAInitialiser(sel.checkedItems)}
        />
        <ActionButton icon={<ClipboardX size={18} />} label={t("linge.incomplets.title", "Linges incomplets")} variant="rapport-global" onClick={() => navigate("/linges?incomplets")} />
        <ActionButton icon={<List size={18} />} label={t("linge.title", "Linges")} variant="details" onClick={() => navigate("/linges")} />
        <ActionButton icon={<RefreshCw size={18} className={chargement ? "animate-spin" : ""} />} label={t("common.refresh", "Actualiser")} variant="details" onClick={() => charger(page)} />
      </ActionBar>

      <FilterPanel>
        <FilterRow>
          <FilterSelect
            label={t("linge.status", "État")}
            value={versSelect(filtres.etat)}
            onChange={setFiltre("etat")}
            allLabel={t("common.all", "Tous")}
            options={ETAT_OPTIONS.map((e) => ({ value: e, label: t(`linge_etat.${e}`, e) }))}
          />
          <FilterSelect
            label={t("linge.category", "Catégorie")}
            value={versSelect(filtres.categorie)}
            onChange={setFiltre("categorie")}
            allLabel={t("common.all", "Tous")}
            options={categories.map((c) => ({ value: c, label: t(`categories.${c}`, c) }))}
          />
          <FilterSelect
            label={t("linge.init.initialisation", "Initialisation")}
            value={filtres.nonInitialises ? "non" : "all"}
            onChange={(v) => setFiltres((f) => ({ ...f, nonInitialises: v === "non" }))}
            allLabel={t("common.all", "Tous")}
            options={[{ value: "non", label: t("linge.init.not_initialised", "Non initialisés") }]}
          />
          <FilterText
            label={t("common.search", "Rechercher")}
            placeholder={t("linge.search_placeholder", "Code-barres ou désignation")}
            value={filtres.search}
            onChange={(v) => setFiltres((f) => ({ ...f, search: v }))}
          />
          <ExportStack
            count={donnees.totalElements}
            onReset={() => setFiltres(FILTRES_VIDES)}
            resetTitle={t("linge.filters.clear", "Supprimer les filtres")}
            style={{ marginLeft: 8 }}
          />
        </FilterRow>
      </FilterPanel>

      <ListSection
        selection={sel}
        unit={t("linge.bulk.unit", "linge")}
        units={t("linge.bulk.units", "linges")}
        bulkActions={[{ label: t("linge.init.button", "Initialiser"), onClick: (l) => setAInitialiser(l) }]}
      >
        <DataTable
          columns={colonnes}
          rows={linges}
          selection={sel}
          onRowClick={(l) => sel.toggle(l.id)}
          loading={chargement}
          loadingText={t("common.loading", "Chargement…")}
          error={erreurListe || undefined}
          emptyText={t("linge.no_articles", "Aucun linge")}
        />
      </ListSection>

      <Pagination
        total={donnees.totalElements || 0}
        page={page + 1}
        totalPages={Math.max(donnees.totalPages || 0, 1)}
        pageSize={pageSize}
        onPage={(p) => { if (!chargement) charger(p - 1); }}
        unit={t("linge.title", "linge(s)").toLowerCase()}
      />

      {aInitialiser && (
        <InitialisationModal
          linges={aInitialiser}
          badgeAgent={badgeAgent}
          onClose={() => setAInitialiser(null)}
          onDone={() => { sel.clear(); charger(page); }}
        />
      )}
    </Page>
  );
}

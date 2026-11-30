import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, Printer, CheckCircle, XCircle, Eye } from "lucide-react";

import BadgeModal from "../../ui/modals/BadgeModal";

import {
  Page, ActionBar, ActionButton,
  FilterPanel, FilterRow, FilterSelect, FilterText, FilterColumnSelect, FilterActions,
  ListSection, DataTable, Pagination, Badge, PersonCell,
  DetailsPage, DetailsButton, KpiTiles, DetailCard, DetailGrid, InfoList, PersonBlock,
  ColumnSettingsModal, useListPage, useRowSelection, exportExcel,
  Code, RowActions, RowButton,
} from "../../kit";
import { IconDetails } from "../../kit/ActionIcons";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8082";
const PAGE_SERVEUR = 500;

const AGENT_STATIQUE = {
  id: "agent-statique",
  matricule: "P0002065",
  nom: "AMER",
  prenom: "MONTASSER",
  nomPrenom: "AMER MONTASSER",
  fonction: "STÉRILISATION",
  service: "Buanderie",
  codeBarre: "P0002065",
  pointeuseActif: true,
  administrateur: false,
  photo: null,
};
const avecAgentStatique = (liste) => (liste.some((a) => a.codeBarre === AGENT_STATIQUE.codeBarre) ? liste : [AGENT_STATIQUE, ...liste]);

const estActif = (v) => v === true || v === 1 || v === "1" || v === "true";
const nomAgent = (a) => a.nomPrenom || `${a.prenom || ""} ${a.nom || ""}`.trim() || a.matricule || `Agent #${a.id}`;
const fonctionAgent = (a) => a.fonctionCode || a.fonction || "";
const serviceAgent = (a) => a.serviceCode || a.service || "";

const ZONES = {
  ZONE_SALE: { label: "Zone sale", variant: "warning" },
  ZONE_PROPRE: { label: "Zone propre", variant: "success" },
};
const libelleZone = (z) => ZONES[z]?.label || z;
const zonesAgent = (a) => a.zones || [];
const etapesAgent = (a) => a.etapes || [];
const cle = (v) => (v == null ? "" : String(v).trim().toUpperCase());

const lireListe = async (url) => {
  try {
    const res = await fetch(`${API_URL}${url}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : (Array.isArray(data?.content) ? data.content : []);
  } catch { return []; }
};

/**
 * Agents habilités (GET /api/personnel-linge-etapes/agents) avec leurs étapes,
 * complétées par la zone de chaque étape (GET /api/linge-etapes).
 */
const chargerAgentsHabilites = async () => {
  const [habilites, etapes] = await Promise.all([
    lireListe("/api/personnel-linge-etapes/agents"),
    lireListe("/api/linge-etapes"),
  ]);
  const zoneParEtape = new Map(etapes.map((e) => [String(e.id), e.zone]));
  return habilites.map((p) => {
    const liste = [...(p.etapes || [])].sort((x, y) => (x.ordre ?? 0) - (y.ordre ?? 0));
    return {
      idInterne: p.id,
      nom: p.nom || "",
      prenom: p.prenom || "",
      matricule: p.matricule || "",
      codeBarre: p.codeBarre || "",
      actifInterne: p.actif,
      etapes: [...new Set(liste.map((e) => e.nom).filter(Boolean))],
      zones: [...new Set(liste.map((e) => e.zone ?? zoneParEtape.get(String(e.id))).filter(Boolean))].sort(),
    };
  });
};

/** Ajoute étapes/zones aux agents RH (rapprochés par matricule ou code-barre) et ajoute les agents habilités absents de la liste RH. */
const fusionnerAgents = (agentsRh, habilites) => {
  const index = new Map();
  habilites.forEach((h) => [h.matricule, h.codeBarre].map(cle).filter(Boolean).forEach((k) => { if (!index.has(k)) index.set(k, h); }));
  const utilises = new Set();
  const fusion = agentsRh.map((a) => {
    const h = index.get(cle(a.matricule)) || index.get(cle(a.codeBarre));
    if (!h) return { ...a, etapes: [], zones: [] };
    utilises.add(h);
    return { ...a, idInterne: h.idInterne, etapes: h.etapes, zones: h.zones, codeBarre: a.codeBarre || h.codeBarre };
  });
  habilites.filter((h) => !utilises.has(h)).forEach((h) => fusion.push({
    ...h,
    id: `interne-${h.idInterne}`,
    nomPrenom: `${h.nom} ${h.prenom}`.trim(),
  }));
  return fusion;
};

const ZoneBadges = ({ zones }) => (zones.length
  ? <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
      {zones.map((z) => <Badge key={z} variant={ZONES[z]?.variant || "default"}>{libelleZone(z)}</Badge>)}
    </span>
  : <span className="kit-muted">Non affecté</span>);

const COLUMNS_DEFAULT = [
  { key: "matricule", label: "Matricule", visible: true, searchable: true },
  { key: "nomPrenom", label: "Nom & Prénom", visible: true, searchable: true },
  { key: "fonction", label: "Fonction", visible: true, searchable: true },
  { key: "service", label: "Service", visible: true, searchable: true },
  { key: "zone", label: "Zone", visible: true, searchable: true },
  { key: "etapes", label: "Étape(s)", visible: true, searchable: true },
  { key: "codeBarre", label: "Code Barre", visible: true, searchable: true },
  { key: "pointeuseActif", label: "Pointeuse active", visible: false, searchable: false },
  { key: "administrateur", label: "Administrateur", visible: false, searchable: false },
  { key: "actions", label: "Actions", visible: true, searchable: false },
];

const searchValue = (a, key) => {
  switch (key) {
    case "nomPrenom": return nomAgent(a);
    case "fonction": return fonctionAgent(a);
    case "service": return serviceAgent(a);
    case "zone": return zonesAgent(a).map(libelleZone).join(", ");
    case "etapes": return etapesAgent(a).join(", ");
    case "pointeuseActif":
    case "administrateur": return estActif(a[key]) ? "Oui" : "Non";
    case "actions": return "";
    default: return a[key] ?? "";
  }
};
const sortValue = (a, key) => String(searchValue(a, key)).toLowerCase();

const StatutBadge = ({ actif }) => (
  <Badge variant={estActif(actif) ? "success" : "danger"}>
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      {estActif(actif) ? <CheckCircle size={12} /> : <XCircle size={12} />}
      {estActif(actif) ? "Actif" : "Inactif"}
    </span>
  </Badge>
);

export default function AgentList() {
  const [agents, setAgents] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [viewMode, setViewMode] = useState("list");
  const [badgeEmployee, setBadgeEmployee] = useState(null);
  const [showColumnSettings, setShowColumnSettings] = useState(false);

  const fetchAgents = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const chargerRh = async () => {
        const tous = [];
        for (let page = 0; ; page += 1) {
          const response = await fetch(`${API_URL}/api/sqlserver/agents?page=${page}&size=${PAGE_SERVEUR}`);
          if (!response.ok) throw new Error(`Erreur chargement agents (${response.status})`);
          const data = await response.json();
          if (Array.isArray(data)) return [...tous, ...data];
          tous.push(...(Array.isArray(data.content) ? data.content : []));
          if (page + 1 >= (data.totalPages ?? 1)) return tous;
        }
      };
      const [rh, habilites] = await Promise.all([
        chargerRh().catch((err) => { console.error("Erreur chargement agents RH :", err); return null; }),
        chargerAgentsHabilites(),
      ]);
      if (rh === null && !habilites.length) setError("Erreur chargement des agents");
      setAgents(fusionnerAgents(avecAgentStatique(rh || []), habilites));
    } catch (err) {
      console.error("Erreur chargement agents :", err);
      setError(err.message);
      setAgents([AGENT_STATIQUE]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchAgents(); }, []);

  const services = useMemo(
    () => [...new Set(agents.map(serviceAgent).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
    [agents]
  );

  const list = useListPage({
    rows: agents,
    columns: COLUMNS_DEFAULT,
    getSearchValue: searchValue,
    getSortValue: sortValue,
    pageSize: 20,
    filters: {
      service: { initial: "all", column: "service", test: (a, v) => v === "all" || serviceAgent(a) === v },
      zone: {
        initial: "all", column: "zone",
        test: (a, v) => v === "all" || (v === "aucune" ? !zonesAgent(a).length : zonesAgent(a).includes(v)),
      },
    },
  });
  const { draft, setFilter } = list;
  const sel = useRowSelection(list.sorted);

  const handleRowClick = (a) => setSelected(selected?.id === a.id ? null : a);
  const openDetails = (a) => { if (a) { setSelected(a); setViewMode("details"); } };

  const openBadgeModal = (a) => {
    if (!a) return;
    setBadgeEmployee({
      nom: a.nom || "",
      prenom: a.prenom || "",
      fonction: fonctionAgent(a),
      matricule: a.matricule || "",
      service: serviceAgent(a),
      zone: zonesAgent(a).map(libelleZone).join(" · "),
      codeBarre: a.codeBarre || "",
      photo: a.photo || null,
    });
  };

  const handleExportExcel = (lignes) => {
    const source = Array.isArray(lignes) ? lignes : list.sorted;
    if (!source.length) return;
    exportExcel({
      fileName: "agents",
      sheetName: "Agents",
      columns: list.visibleColumns.filter((c) => c.key !== "actions"),
      rows: source,
      getValue: searchValue,
    });
  };

  const TABLE_COLUMNS = {
    matricule: { label: "Matricule", sortable: true, render: (a) => <Code>{a.matricule}</Code> },
    nomPrenom: {
      label: "Nom & Prénom", sortable: true,
      render: (a) => <PersonCell id={a.id} nom={a.nom} prenom={a.prenom} label={nomAgent(a)} sub={fonctionAgent(a)} />,
    },
    fonction: { label: "Fonction", sortable: true, render: (a) => fonctionAgent(a) || "—" },
    service: { label: "Service", sortable: true, render: (a) => (serviceAgent(a) ? <Badge variant="info">{serviceAgent(a)}</Badge> : "—") },
    zone: { label: "Zone", sortable: true, render: (a) => <ZoneBadges zones={zonesAgent(a)} /> },
    etapes: { label: "Étape(s)", sortable: true, render: (a) => etapesAgent(a).join(", ") || "—" },
    codeBarre: { label: "Code Barre", sortable: true, render: (a) => <Code>{a.codeBarre}</Code> },
    actions: {
      label: "Actions", align: "center",
      render: (a) => (
        <RowActions>
          <RowButton icon={Eye} title="Détails" onClick={() => openDetails(a)} />
          <RowButton icon={Printer} title="Imprimer le badge" onClick={() => openBadgeModal(a)} />
        </RowActions>
      ),
    },
    pointeuseActif: { label: "Pointeuse active", sortable: true, render: (a) => <StatutBadge actif={a.pointeuseActif} /> },
    administrateur: { label: "Administrateur", sortable: true, render: (a) => <StatutBadge actif={a.administrateur} /> },
  };

  return (
    <Page>
      {viewMode === "list" && (
        <>
          <ActionBar>
            <ActionButton
              icon={<RefreshCw size={18} className={isLoading ? "animate-spin" : ""} />}
              label="Actualiser"
              variant="details"
              disabled={isLoading}
              onClick={fetchAgents}
            />
            <ActionButton icon={IconDetails} label="Détails" variant="details" disabled={!selected} onClick={() => openDetails(selected)} />
            <ActionButton icon={Printer} label="Badge" variant="imprimer" disabled={!selected} onClick={() => openBadgeModal(selected)} />
          </ActionBar>

          <FilterPanel>
            <FilterRow>
              <FilterColumnSelect value={draft.searchColumn} onChange={(v) => setFilter("searchColumn", v)} columns={list.columnSettings} />
              <FilterText
                label="Recherche"
                placeholder="Matricule, nom, prénom, fonction, service..."
                value={draft.searchTerm}
                onChange={(v) => setFilter("searchTerm", v)}
                onEnter={list.apply}
              />
              {list.isColVisible("zone") && (
                <FilterSelect
                  label="Zone"
                  value={draft.zone}
                  onChange={(v) => setFilter("zone", v)}
                  options={[
                    ...Object.entries(ZONES).map(([value, z]) => ({ value, label: z.label })),
                    { value: "aucune", label: "Non affecté" },
                  ]}
                />
              )}
              {list.isColVisible("service") && (
                <FilterSelect
                  label="Service"
                  value={draft.service}
                  onChange={(v) => setFilter("service", v)}
                  options={services.map((s) => ({ value: s, label: s }))}
                />
              )}
              <FilterActions
                onSearch={list.apply}
                count={list.sorted.length}
                onExcel={() => handleExportExcel()}
                onReset={list.reset}
                onColumns={() => setShowColumnSettings(true)}
              />
            </FilterRow>
          </FilterPanel>

          <ListSection
            selection={sel}
            unit="agent"
            units="agents"
            bulkActions={[{ label: "Exporter Excel", onClick: (l) => handleExportExcel(l) }]}
          >
            <DataTable
              columns={TABLE_COLUMNS}
              visible={list.visibleColumns}
              rows={list.paginated}
              sort={list.sort}
              onSort={list.toggleSort}
              selection={sel}
              activeId={selected?.id}
              onRowClick={handleRowClick}
              onRowDoubleClick={openDetails}
              loading={isLoading && !agents.length}
              error={error}
              emptyText="Aucun agent trouvé"
            />
            <Pagination
              total={list.sorted.length}
              page={list.page}
              totalPages={list.totalPages}
              pageSize={list.pageSize}
              onPage={list.setPage}
              unit="agent(s)"
            />
          </ListSection>
        </>
      )}

      {viewMode === "details" && selected && (
        <DetailsPage
          onBack={() => setViewMode("list")}
          eyebrow="Agent"
          title={`${selected.matricule || `#${selected.id}`} · ${nomAgent(selected)}`}
          badge={serviceAgent(selected) ? <Badge variant="info" style={{ padding: "10px 18px", fontSize: "0.85rem" }}>{serviceAgent(selected)}</Badge> : null}
          actions={<DetailsButton icon={Printer} onClick={() => openBadgeModal(selected)}>Imprimer le badge</DetailsButton>}
        >
          <KpiTiles items={[
            { label: "Fonction", value: fonctionAgent(selected) || "—", tone: "blue" },
            { label: "Zone", value: zonesAgent(selected).map(libelleZone).join(" · ") || "Non affecté", tone: "green" },
            { label: "Pointeuse", value: estActif(selected.pointeuseActif) ? "Active" : "Inactive", tone: estActif(selected.pointeuseActif) ? "green" : "amber" },
            { label: "Administrateur", value: estActif(selected.administrateur) ? "Oui" : "Non", tone: "violet" },
          ]} />
          <DetailGrid>
            <DetailCard title="Personne">
              <PersonBlock id={selected.id} nom={selected.nom} prenom={selected.prenom} name={nomAgent(selected)} sub={fonctionAgent(selected)} />
              <InfoList items={[
                { label: "Nom", value: selected.nom },
                { label: "Prénom", value: selected.prenom },
                { label: "Service", value: serviceAgent(selected) },
              ]} />
            </DetailCard>
            <DetailCard title="Affectation">
              <InfoList items={[
                { label: "Zone", value: <ZoneBadges zones={zonesAgent(selected)} /> },
                { label: "Étape(s)", value: etapesAgent(selected).join(", ") || null, wide: true },
              ]} />
            </DetailCard>
            <DetailCard title="Identification">
              <InfoList items={[
                { label: "ID", value: selected.id },
                { label: "ID interne", value: selected.idInterne ?? null },
                { label: "Matricule", value: selected.matricule },
                { label: "Code Barre", value: selected.codeBarre },
                { label: "Pointeuse active", value: <StatutBadge actif={selected.pointeuseActif} /> },
                { label: "Administrateur", value: <StatutBadge actif={selected.administrateur} /> },
              ]} />
            </DetailCard>
          </DetailGrid>
        </DetailsPage>
      )}

      <BadgeModal isOpen={!!badgeEmployee} onClose={() => setBadgeEmployee(null)} employee={badgeEmployee} />

      <ColumnSettingsModal
        show={showColumnSettings}
        onClose={() => setShowColumnSettings(false)}
        columns={list.columnSettings}
        onToggleVisibility={list.toggleColumnVisibility}
        onToggleSearch={list.toggleColumnSearchability}
      />
    </Page>
  );
}

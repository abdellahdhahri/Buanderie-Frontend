import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import Barcode from "react-barcode";
import { RefreshCw, Pencil, Printer, Trash2, History, Undo2, Archive, Search } from "lucide-react";
import Swal from "../../kit/dialogueApi";
import { printLabel } from "../../../utils/labels";
import { getServices } from "../../../services/arsenalService";
import {
  etagereService, STATUTS_ETAGERE, STATUT_VARIANT, occupationTexte,
} from "../../../services/etagereService";
import { CATEGORIES_LINGE, getCategorieMeta } from "../../../constants/categoriesLinge";
import {
  Page, ActionBar, ActionButton,
  FilterPanel, FilterRow, FilterSelect, FilterText, FilterActions,
  ListSection, DataTable, Pagination, Badge,
  Modal, Button, FormField, FormGrid, Code,
  DetailsPage, DetailsButton, KpiTiles, DetailCard, StatChips,
  RowActions, RowButton, ColumnSettingsModal, useListPage, exportExcel,
} from "../../kit";
import { IconAjouter } from "../../kit/ActionIcons";

const COLUMNS_DEFAULT = [
  { key: "code", label: "Code", visible: true, searchable: true },
  { key: "service", label: "Service", visible: true, searchable: true },
  { key: "occupation", label: "Occupation / capacité", visible: true, searchable: false },
  { key: "statut", label: "Statut", visible: true, searchable: false },
  { key: "codeBarre", label: "Code-barres", visible: false, searchable: true },
  { key: "description", label: "Description", visible: false, searchable: true },
  { key: "actions", label: "Actions", visible: true, searchable: false },
];

const FORM_VIDE = { code: "", description: "", serviceId: "", uniformes: false, horsService: false, capacite: "", actif: true };

/** Étagère « spéciale » (uniformes ou hors service) : pas de service rattaché. */
const sansService = (rec) => !!(rec.uniformes || rec.horsService);

/** Barre d'occupation : vert < 80 %, orange < 100 %, rouge plein. */
function OccupationBar({ e }) {
  const occ = e.occupation ?? 0;
  const pct = e.capacite ? Math.min(100, Math.round((occ / e.capacite) * 100)) : null;
  const couleur = pct == null ? "#0794a4" : pct >= 100 ? "#dc2626" : pct >= 80 ? "#d97706" : "#16a34a";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 140 }}>
      <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700, minWidth: 56 }}>{occupationTexte(e)}</span>
      {pct != null && (
        <span style={{ flex: 1, height: 6, borderRadius: 4, background: "#e2e8f0", overflow: "hidden" }} aria-hidden="true">
          <i style={{ display: "block", width: `${pct}%`, height: "100%", background: couleur }} />
        </span>
      )}
    </div>
  );
}

function StatutBadge({ e, libelles, inactif }) {
  return (
    <>
      <Badge variant={STATUT_VARIANT[e.statut] || "secondary"}>{libelles[e.statut] || e.statut}</Badge>
      {e.actif === false && <Badge variant="secondary" style={{ marginLeft: 6 }}>{inactif}</Badge>}
    </>
  );
}

export default function EtagereList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [etageres, setEtageres] = useState([]);
  const [services, setServices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [rafraichir, setRafraichir] = useState(0);
  const [form, setForm] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showColumnSettings, setShowColumnSettings] = useState(false);

  // Contenu (vue détail)
  // Contenu chargé, indexé par « paramètre#version » pour savoir s'il est à jour
  const [contenuEtat, setContenuEtat] = useState({ cle: null, data: null });
  const [versionContenu, setVersionContenu] = useState(0);
  const [filtreCategorie, setFiltreCategorie] = useState("all");
  const [rechercheContenu, setRechercheContenu] = useState("");

  const libelles = useMemo(() => ({
    VIDE: t("etageres.status.VIDE", "Vide"),
    DISPONIBLE: t("etageres.status.DISPONIBLE", "Disponible"),
    PLEINE: t("etageres.status.PLEINE", "Pleine"),
  }), [t]);

  useEffect(() => {
    getServices().then(setServices).catch(() => setServices([]));
  }, []);

  useEffect(() => {
    let actif = true;
    etagereService.rechercher()
      .then((data) => actif && setEtageres(Array.isArray(data) ? data : []))
      .catch((err) => actif && Swal.fire({ title: t("common.error"), text: err.message, icon: "error" }))
      .finally(() => actif && setIsLoading(false));
    return () => { actif = false; };
  }, [rafraichir, t]);

  const recharger = useCallback(() => {
    setIsLoading(true);
    setRafraichir((n) => n + 1);
  }, []);

  const nomService = (id) => {
    const s = services.find((x) => String(x.id) === String(id));
    return s ? (s.nom || s.code) : null;
  };

  const columns = useMemo(() => COLUMNS_DEFAULT.map((c) => ({
    ...c,
    label: {
      code: t("common.code", "Code"),
      service: t("linge.service", "Service"),
      occupation: t("etageres.occupation_capacity", "Occupation / capacité"),
      statut: t("common.status", "Statut"),
      codeBarre: t("etageres.barcode", "Code-barres"),
      description: t("common.description", "Description"),
      actions: t("common.actions", "Actions"),
    }[c.key] || c.label,
  })), [t]);

  const searchValue = (e, key) => {
    switch (key) {
      case "occupation": return e.occupation ?? 0;
      case "statut": return libelles[e.statut] || e.statut;
      case "actions": return "";
      default: return e[key] ?? "";
    }
  };

  const list = useListPage({
    rows: etageres,
    columns,
    getSearchValue: searchValue,
    getSortValue: (e, key) => (key === "occupation" ? (e.occupation ?? 0) : String(searchValue(e, key)).toLowerCase()),
    filters: {
      service: {
        initial: "all",
        test: (e, v) => v === "all" || (v === "uniformes" ? e.uniformes : v === "horsService" ? e.horsService : String(e.serviceId) === v),
      },
      statut: { initial: "all", test: (e, v) => v === "all" || e.statut === v },
      actif: { initial: "oui", test: (e, v) => v === "all" || (v === "oui" ? e.actif !== false : e.actif === false) },
    },
  });
  const { draft, setFilter } = list;

  // Les listes déroulantes s'appliquent immédiatement (la recherche : Entrée ou loupe)
  useEffect(() => { list.apply(); }, [draft.service, draft.statut, draft.actif]); // eslint-disable-line react-hooks/exhaustive-deps

  const compteurs = useMemo(() => {
    const c = { VIDE: 0, DISPONIBLE: 0, PLEINE: 0 };
    etageres.filter((e) => e.actif !== false).forEach((e) => { c[e.statut] = (c[e.statut] || 0) + 1; });
    return c;
  }, [etageres]);

  // ─── Contenu d'une étagère ───
  // Ouverture directe : /etageres?etagere=<id ou code-barres> (détail linge, localiser…)
  const etagereParam = params.get("etagere");
  const cleContenu = etagereParam ? `${etagereParam}#${versionContenu}` : null;
  const memeEtagere = !!etagereParam && String(contenuEtat.cle || "").startsWith(`${etagereParam}#`);
  const contenu = memeEtagere ? contenuEtat.data : null;
  const selected = contenu;
  const isContenuLoading = cleContenu !== null && contenuEtat.cle !== cleContenu;
  const chargerContenu = useCallback(() => setVersionContenu((v) => v + 1), []);

  useEffect(() => {
    if (!cleContenu) return undefined;
    let actif = true;
    etagereService.contenu(etagereParam)
      .then((data) => actif && setContenuEtat({ cle: cleContenu, data }))
      .catch((err) => {
        if (!actif) return;
        Swal.fire({ title: t("common.error"), text: err.message, icon: "error" });
        setParams({}, { replace: true });
      });
    return () => { actif = false; };
  }, [cleContenu]); // eslint-disable-line react-hooks/exhaustive-deps

  const ouvrirContenu = (e) => {
    if (!e) return;
    setFiltreCategorie("all");
    setRechercheContenu("");
    setParams({ etagere: String(e.id) });
  };
  const fermerContenu = () => { setParams({}); recharger(); };

  const lignesContenu = useMemo(() => {
    const q = rechercheContenu.trim().toLowerCase();
    return (contenu?.linges || []).filter((l) => {
      if (filtreCategorie !== "all" && (l.categorie || "SANS_CATEGORIE") !== filtreCategorie) return false;
      if (!q) return true;
      return [l.codeBarre, l.designation].some((v) => v && String(v).toLowerCase().includes(q));
    });
  }, [contenu, filtreCategorie, rechercheContenu]);

  const retirer = async (l) => {
    const r = await Swal.fire({
      title: t("etageres.remove_title", "Retirer de l'étagère ?"),
      text: t("etageres.remove_text", { code: l.codeBarre, defaultValue: `Le linge ${l.codeBarre} ne sera plus associé à cette étagère.` }),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: t("etageres.remove", "Retirer"),
      cancelButtonText: t("common.cancel"),
    });
    if (!r.isConfirmed) return;
    try {
      await etagereService.retirer(l.codeBarre);
      chargerContenu();
    } catch (err) {
      Swal.fire({ title: t("common.error"), text: err.message, icon: "error" });
    }
  };

  // ─── Formulaire ───
  const ouvrirForm = (e) => setForm({
    etagere: e,
    rec: e
      ? { code: e.code || "", description: e.description || "", serviceId: e.serviceId ?? "", uniformes: !!e.uniformes, horsService: !!e.horsService, capacite: e.capacite ?? "", actif: e.actif !== false }
      : { ...FORM_VIDE },
  });
  const setRec = (patch) => setForm((f) => ({ ...f, rec: { ...f.rec, ...patch } }));

  const enregistrer = async (ev) => {
    ev.preventDefault();
    const { etagere, rec } = form;
    if (!rec.code.trim()) return;
    if (!sansService(rec) && !rec.serviceId) {
      Swal.fire({ title: t("etageres.errors.service_required", "Service obligatoire (sauf étagère d'uniformes ou hors service)."), icon: "warning" });
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        code: rec.code.trim(),
        description: rec.description?.trim() || null,
        uniformes: rec.uniformes,
        horsService: rec.horsService,
        serviceId: sansService(rec) ? null : Number(rec.serviceId),
        capacite: rec.capacite === "" ? null : Number(rec.capacite),
        actif: rec.actif,
      };
      const saved = etagere ? await etagereService.modifier(etagere.id, payload) : await etagereService.creer(payload);
      const enrichi = { ...saved, service: saved.horsService ? "Hors service" : saved.uniformes ? "Uniformes" : nomService(saved.serviceId), occupation: etagere?.occupation ?? 0 };
      // On garde le formulaire ouvert pour afficher le code-barres généré et imprimer l'étiquette
      setForm({ etagere: enrichi, rec: { ...rec }, enregistre: true });
      recharger();
      if (selected?.id === saved.id) chargerContenu();
    } catch (err) {
      Swal.fire({ title: t("common.error"), text: err.message, icon: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const supprimer = async (e) => {
    if (!e) return;
    if ((e.occupation ?? 0) > 0) {
      Swal.fire({ title: t("etageres.errors.not_empty", "Étagère non vide : videz-la avant de la supprimer."), icon: "warning" });
      return;
    }
    const r = await Swal.fire({
      title: t("etageres.delete_title", "Supprimer l'étagère ?"),
      text: `${e.service || ""} – ${e.code}`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: t("common.delete"),
      cancelButtonText: t("common.cancel"),
    });
    if (!r.isConfirmed) return;
    try {
      await etagereService.supprimer(e.id);
      if (selected?.id === e.id) fermerContenu();
      else recharger();
    } catch (err) {
      Swal.fire({ title: t("common.error"), text: err.message, icon: "error" });
    }
  };

  const imprimer = (e) => e && printLabel("etagere", e, { t, services });

  const exporter = () => exportExcel({
    fileName: "etageres",
    sheetName: t("etageres.title", "Étagères"),
    columns: list.visibleColumns.filter((c) => c.key !== "actions"),
    rows: list.sorted,
    getValue: (e, key) => (key === "occupation" ? occupationTexte(e) : searchValue(e, key)),
  });

  const statutBadge = (e) => <StatutBadge e={e} libelles={libelles} inactif={t("common.inactive", "Inactive")} />;

  const TABLE_COLUMNS = {
    code: { label: t("common.code", "Code"), sortable: true, render: (e) => <strong>{e.code}</strong> },
    service: {
      label: t("linge.service", "Service"),
      sortable: true,
      render: (e) => <Badge variant={e.horsService ? "danger" : e.uniformes ? "warning" : "info"}>{e.service || "—"}</Badge>,
    },
    occupation: { label: t("etageres.occupation_capacity", "Occupation / capacité"), sortable: true, render: (e) => <OccupationBar e={e} /> },
    statut: { label: t("common.status", "Statut"), sortable: true, render: statutBadge },
    codeBarre: { label: t("etageres.barcode", "Code-barres"), sortable: true, render: (e) => <Code>{e.codeBarre}</Code> },
    description: { label: t("common.description", "Description"), render: (e) => e.description || "—" },
    actions: {
      label: t("common.actions", "Actions"),
      render: (e) => (
        <RowActions>
          <RowButton icon={Archive} title={t("etageres.content", "Contenu")} onClick={() => ouvrirContenu(e)} />
          <RowButton icon={Pencil} title={t("common.edit")} onClick={() => ouvrirForm(e)} />
          <RowButton icon={Printer} title={t("etageres.print_label", "Imprimer l'étiquette")} onClick={() => imprimer(e)} />
          <RowButton icon={Trash2} tone="danger" title={t("common.delete")} disabled={(e.occupation ?? 0) > 0} onClick={() => supprimer(e)} />
        </RowActions>
      ),
    },
  };

  const LINGE_COLUMNS = {
    codeBarre: { label: t("linge.tracking_code", "Code de suivi"), render: (l) => <Code>{l.codeBarre}</Code> },
    categorie: {
      label: t("linge.category", "Catégorie"),
      render: (l) => {
        const { Icon, accent } = getCategorieMeta(l.categorie);
        return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: accent, fontWeight: 600 }}><Icon size={14} />{t(`categories.${l.categorie}`, l.categorie || "—")}</span>;
      },
    },
    designation: { label: t("common.designation", "Désignation"), render: (l) => l.designation || "—" },
    actions: {
      label: t("common.actions", "Actions"),
      render: (l) => (
        <RowActions>
          <RowButton icon={History} title={t("bacs.history", "Historique")} onClick={() => navigate(`/tracking?code=${encodeURIComponent(l.codeBarre)}`)} />
          <RowButton icon={Undo2} tone="danger" title={t("etageres.remove", "Retirer")} onClick={() => retirer(l)} />
        </RowActions>
      ),
    },
  };

  // ─── Vue contenu ───
  if (etagereParam && selected) {
    const parCategorie = contenu?.parCategorie || {};
    const categoriesPresentes = CATEGORIES_LINGE.filter((c) => parCategorie[c]).concat(parCategorie.SANS_CATEGORIE ? ["SANS_CATEGORIE"] : []);
    return (
      <Page>
        <DetailsPage
          onBack={fermerContenu}
          eyebrow={t("etageres.shelf", "Étagère")}
          title={`${selected.service || "—"} – ${selected.code}`}
          badge={statutBadge(selected)}
          actions={(
            <>
              <DetailsButton icon={RefreshCw} onClick={chargerContenu}>{t("common.refresh")}</DetailsButton>
              <DetailsButton icon={Printer} onClick={() => imprimer(selected)}>{t("etageres.print_label", "Imprimer l'étiquette")}</DetailsButton>
              <DetailsButton icon={Pencil} onClick={() => ouvrirForm(selected)}>{t("common.edit")}</DetailsButton>
            </>
          )}
        >
          <KpiTiles items={[
            { label: t("etageres.occupation_capacity", "Occupation / capacité"), value: occupationTexte(selected), tone: "blue" },
            { label: t("common.status", "Statut"), value: libelles[selected.statut] || selected.statut, tone: selected.statut === "PLEINE" ? "red" : "green" },
            { label: t("linge.service", "Service"), value: selected.service || "—", tone: "violet" },
            { label: t("etageres.barcode", "Code-barres"), value: selected.codeBarre || "—", tone: "amber" },
          ]} />

          <DetailCard title={t("etageres.content", "Contenu")}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 }}>
              <button type="button" className={`kit-chip ${filtreCategorie === "all" ? "kit-chip--info" : ""}`} onClick={() => setFiltreCategorie("all")}>
                <strong>{(contenu?.linges || []).length}</strong> {t("common.all", "Tous")}
              </button>
              {categoriesPresentes.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`kit-chip ${filtreCategorie === c ? "kit-chip--info" : ""}`}
                  style={{ color: getCategorieMeta(c).accent }}
                  onClick={() => setFiltreCategorie(filtreCategorie === c ? "all" : c)}
                >
                  <strong>{parCategorie[c]}</strong> {t(`categories.${c}`, c === "SANS_CATEGORIE" ? "Sans catégorie" : c)}
                </button>
              ))}
              <div style={{ marginLeft: "auto", position: "relative", minWidth: 240 }}>
                <Search size={15} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                <input
                  value={rechercheContenu}
                  onChange={(e) => setRechercheContenu(e.target.value)}
                  placeholder={t("etageres.search_content", "Rechercher un linge (code, désignation)")}
                  style={{ width: "100%", padding: "8px 10px 8px 32px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                />
              </div>
            </div>
            <DataTable
              columns={LINGE_COLUMNS}
              rows={lignesContenu}
              rowKey={(l) => l.lingeId ?? l.codeBarre}
              onRowDoubleClick={(l) => navigate(`/tracking?code=${encodeURIComponent(l.codeBarre)}`)}
              loading={isContenuLoading}
              loadingText={t("common.loading")}
              emptyText={(contenu?.linges || []).length ? t("etageres.no_match", "Aucun linge ne correspond aux filtres.") : t("etageres.empty", "Étagère vide.")}
            />
          </DetailCard>
        </DetailsPage>
        {form && renderForm()}
      </Page>
    );
  }

  function renderForm() {
    const { etagere, rec, enregistre } = form;
    return (
      <Modal
        className="kit-std-form"
        size="md"
        title={etagere ? `${t("etageres.edit", "Modifier l'étagère")} · ${etagere.code}` : t("etageres.new", "Nouvelle étagère")}
        onClose={isSaving ? undefined : () => setForm(null)}
        footer={enregistre ? (
          <>
            <Button variant="secondary" icon={<Printer size={16} />} onClick={() => imprimer(etagere)}>{t("etageres.print_label", "Imprimer l'étiquette")}</Button>
            <Button onClick={() => setForm(null)}>{t("common.close")}</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setForm(null)} disabled={isSaving}>{t("common.cancel")}</Button>
            <Button type="submit" form="etagere-form" disabled={isSaving}>{isSaving ? t("common.saving") : t("common.save")}</Button>
          </>
        )}
      >
        {enregistre && (
          <div className="kit-alert" style={{ padding: "8px 12px", borderRadius: 8, background: "#16a34a14", color: "#15803d", fontWeight: 600, marginBottom: 12 }}>
            {t("etageres.saved", "Étagère enregistrée.")}
          </div>
        )}
        <form id="etagere-form" onSubmit={enregistrer}>
          <FormGrid>
            <FormField label={t("common.code", "Code")} required hint={t("etageres.code_hint", "Libellé visible sur l'étagère (ex. B2)")}>
              <input value={rec.code} onChange={(e) => setRec({ code: e.target.value.toUpperCase() })} placeholder="B2" required disabled={enregistre} />
            </FormField>
            <FormField label={t("etageres.capacity", "Capacité")} hint={t("etageres.capacity_hint", "Vide = illimitée")}>
              <input type="number" min="1" value={rec.capacite} onChange={(e) => setRec({ capacite: e.target.value })} placeholder="40" disabled={enregistre} />
            </FormField>
            <FormField label={t("etageres.type", "Type")} span={sansService(rec)}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", paddingTop: 8 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={rec.uniformes}
                    onChange={(e) => setRec({ uniformes: e.target.checked, horsService: e.target.checked ? false : rec.horsService, serviceId: e.target.checked ? "" : rec.serviceId })}
                    disabled={enregistre}
                  />
                  {t("etageres.uniforms", "Étagère « uniformes »")}
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={rec.horsService}
                    onChange={(e) => setRec({ horsService: e.target.checked, uniformes: e.target.checked ? false : rec.uniformes, serviceId: e.target.checked ? "" : rec.serviceId })}
                    disabled={enregistre}
                  />
                  {t("etageres.out_of_service", "Étagère hors service")}
                </label>
              </div>
              {rec.horsService && (
                <small className="kit-hint">{t("etageres.out_of_service_hint", "Reçoit les linges en réclamation (trou, déchiré…) ; elle se remplit depuis l'écran Réclamation.")}</small>
              )}
            </FormField>
            {!sansService(rec) && (
              <FormField label={t("linge.service", "Service")} required>
                <select value={rec.serviceId} onChange={(e) => setRec({ serviceId: e.target.value })} disabled={enregistre}>
                  <option value="">{t("etageres.choose_service", "— Choisir un service —")}</option>
                  {services.map((s) => <option key={s.id} value={s.id}>{s.nom || s.code}</option>)}
                </select>
              </FormField>
            )}
            <FormField label={t("common.description", "Description")} span>
              <input value={rec.description} onChange={(e) => setRec({ description: e.target.value })} disabled={enregistre} />
            </FormField>
            {etagere && (
              <FormField label={t("common.status", "Statut")}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500, paddingTop: 8 }}>
                  <input type="checkbox" checked={rec.actif} onChange={(e) => setRec({ actif: e.target.checked })} disabled={enregistre} />
                  {t("common.active", "Active")}
                </label>
              </FormField>
            )}
          </FormGrid>
        </form>
        {etagere?.codeBarre && (
          <div style={{ marginTop: 16, padding: 12, border: "1px dashed #cbd5e1", borderRadius: 10, textAlign: "center" }}>
            <small style={{ display: "block", color: "#64748b", marginBottom: 4 }}>{t("etageres.generated_barcode", "Code-barres généré")}</small>
            <Barcode value={etagere.codeBarre} height={56} fontSize={14} margin={4} />
            {!enregistre && (
              <div style={{ marginTop: 8 }}>
                <Button variant="secondary" icon={<Printer size={16} />} onClick={() => imprimer(etagere)}>{t("etageres.print_label", "Imprimer l'étiquette")}</Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    );
  }

  // ─── Vue liste ───
  return (
    <Page>
      <ActionBar>
        <ActionButton icon={IconAjouter} label={t("etageres.new", "Nouvelle étagère")} variant="ajouter" onClick={() => ouvrirForm(null)} />
        <ActionButton icon={<RefreshCw size={18} className={isLoading ? "animate-spin" : ""} />} label={t("common.refresh")} variant="details" onClick={recharger} />
      </ActionBar>

      <StatChips items={[
        { label: t("etageres.title", "Étagères"), value: etageres.filter((e) => e.actif !== false).length },
        { label: libelles.VIDE, value: compteurs.VIDE, tone: "default" },
        { label: libelles.DISPONIBLE, value: compteurs.DISPONIBLE, tone: "success" },
        { label: libelles.PLEINE, value: compteurs.PLEINE, tone: "danger" },
      ]} />

      <FilterPanel>
        <FilterRow>
          <FilterText
            label={t("common.search", "Recherche")}
            placeholder={t("etageres.search_placeholder", "Code, code-barres, service…")}
            value={draft.searchTerm}
            onChange={(v) => setFilter("searchTerm", v)}
            onEnter={list.apply}
          />
          <FilterSelect
            label={t("linge.service", "Service")}
            value={draft.service}
            onChange={(v) => setFilter("service", v)}
            allLabel={t("common.all", "Tous")}
            options={[
              { value: "uniformes", label: t("etageres.uniforms_short", "Uniformes") },
              { value: "horsService", label: t("etageres.out_of_service_short", "Hors service") },
              ...services.map((s) => ({ value: String(s.id), label: s.nom || s.code })),
            ]}
          />
          <FilterSelect
            label={t("common.status", "Statut")}
            value={draft.statut}
            onChange={(v) => setFilter("statut", v)}
            allLabel={t("common.all", "Tous")}
            options={STATUTS_ETAGERE.map((s) => ({ value: s, label: libelles[s] }))}
          />
          <FilterSelect
            label={t("etageres.active", "Actif")}
            value={draft.actif}
            onChange={(v) => setFilter("actif", v)}
            allLabel={t("common.all", "Tous")}
            options={[
              { value: "oui", label: t("common.yes", "Oui") },
              { value: "non", label: t("common.no", "Non") },
            ]}
          />
          <FilterActions
            onSearch={list.apply}
            count={list.sorted.length}
            onExcel={exporter}
            onReset={list.reset}
            onColumns={() => setShowColumnSettings(true)}
          />
        </FilterRow>
      </FilterPanel>

      <ListSection unit={t("etageres.shelf", "étagère")} units={t("etageres.shelves", "étagères")}>
        <DataTable
          columns={TABLE_COLUMNS}
          visible={list.visibleColumns}
          rows={list.paginated}
          sort={list.sort}
          onSort={list.toggleSort}
          onRowClick={ouvrirContenu}
          rowClassName={(e) => (e.actif === false ? "kit-row-inactive" : "")}
          loading={isLoading && !etageres.length}
          loadingText={t("common.loading")}
          emptyText={etageres.length ? t("etageres.no_match_shelves", "Aucune étagère ne correspond aux filtres.") : t("etageres.no_data", "Aucune étagère. Créez-en une avec « Nouvelle étagère ».")}
        />
        <Pagination total={list.sorted.length} page={list.page} totalPages={list.totalPages} pageSize={list.pageSize} onPage={list.setPage} unit={t("etageres.shelves", "étagère(s)")} />
      </ListSection>

      {form && renderForm()}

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


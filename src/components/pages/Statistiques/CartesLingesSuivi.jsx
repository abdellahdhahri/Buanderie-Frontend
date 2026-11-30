import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Archive, CheckCircle2, Search, TriangleAlert } from "lucide-react";
import { getCategorieMeta, CATEGORIES_LINGE } from "../../../constants/categoriesLinge";
import { formatDateTime } from "../../../utils/appSettings";

/* ═══════════════════════════════════════════════════════════════════════════
   Détail des KPI « Linges manquants » / « Linges en réclamation » (fenêtre ouverte
   depuis la tuile KPI). Répartition = parc complet ; la liste suit les filtres.
   ═══════════════════════════════════════════════════════════════════════════ */

const num = (n) => (Number(n) || 0).toLocaleString("fr-FR");
const contient = (valeurs, q) => !q || valeurs.some((v) => v != null && String(v).toLowerCase().includes(q));

const COULEURS_TYPE = {
  TROU: "#ef4444", DECHIRE: "#8b5cf6", COUTURE_ABIMEE: "#ec4899", BOUTON_MANQUANT: "#0ea5e9",
  A_REFORMER: "#f97316", TACHE_PERSISTANTE: "#f59e0b", MAL_LAVE: "#06b6d4", AUTRE: "#64748b",
};

/** Barres de répartition : un clic filtre la liste sur la valeur. */
function Repartition({ entrees, total, actif, onChoisir, couleur, libelle }) {
  if (!entrees.length) return null;
  return (
    <ul className="sbl-rep">
      {entrees.map(([cle, valeur]) => {
        const p = total > 0 ? Math.round((valeur / total) * 100) : 0;
        return (
          <li key={cle}>
            <button
              type="button"
              className={actif === cle ? "is-on" : ""}
              onClick={() => onChoisir(actif === cle ? "all" : cle)}
              style={{ "--c": couleur(cle) }}
              title={`${libelle(cle)} · ${valeur}`}
            >
              <span className="sbl-rep__name">{libelle(cle)}</span>
              <span className="sbl-rep__bar"><i style={{ width: `${Math.max(3, p)}%` }} /></span>
              <b>{num(valeur)}</b>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ChampRecherche({ value, onChange, placeholder }) {
  return (
    <label className="sbl-search">
      <Search size={14} aria-hidden="true" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </label>
  );
}

function Categorie({ cle, t }) {
  if (!cle) return "—";
  const { Icon, accent } = getCategorieMeta(cle);
  return <span className="sbl-cat" style={{ color: accent }}><Icon size={13} />{t(`categories.${cle}`, cle === "SANS_CATEGORIE" ? "Sans catégorie" : cle)}</span>;
}

// ─── Linges manquants ─────────────────────────────────────────────────────
export function DetailLingesManquants({ donnees, onNaviguer }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const aller = (url) => { onNaviguer?.(); navigate(url); };
  const [service, setService] = useState("all");
  const [recherche, setRecherche] = useState("");

  const linges = useMemo(() => donnees?.linges || [], [donnees]);
  const total = donnees?.total ?? linges.length;
  const parService = Object.entries(donnees?.parService || {}).sort((a, b) => b[1] - a[1]);
  const nomService = (l) => l.service || "Sans service";

  const filtres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return linges.filter((l) => (service === "all" || nomService(l) === service)
      && contient([l.codeBarre, l.designation, l.service], q));
  }, [linges, service, recherche]);

  return (
    <div className="sbl">
      {total === 0 ? (
        <div className="sb-ok"><CheckCircle2 size={28} /><strong>{t("stats_board.no_missing", "Aucun linge manquant")}</strong></div>
      ) : (
        <>
          <Repartition
            entrees={parService}
            total={total}
            actif={service}
            onChoisir={setService}
            couleur={() => "#ef4444"}
            libelle={(c) => c}
          />
          <div className="sbl-filters">
            <select value={service} onChange={(e) => setService(e.target.value)} aria-label={t("linge.service", "Service")}>
              <option value="all">{t("stats_board.all_services", "Tous les services")}</option>
              {parService.map(([s]) => <option key={s} value={s}>{s}</option>)}
            </select>
            <ChampRecherche value={recherche} onChange={setRecherche} placeholder={t("stats_board.search_linen", "Code-barres, désignation…")} />
          </div>
          <div className="sbl-table">
            <table>
              <thead>
                <tr>
                  <th>{t("etageres.barcode", "Code-barres")}</th>
                  <th>{t("linge.category", "Catégorie")}</th>
                  <th>{t("linge.service", "Service")}</th>
                  <th>{t("stats_board.declared_on", "Déclaré le")}</th>
                </tr>
              </thead>
              <tbody>
                {filtres.map((l) => (
                  <tr key={l.lingeId ?? l.codeBarre} onClick={() => aller(`/tracking?code=${encodeURIComponent(l.codeBarre)}`)} title={t("bacs.history", "Historique")}>
                    <td><code>{l.codeBarre || "—"}</code></td>
                    <td><Categorie cle={l.categorie} t={t} /></td>
                    <td>{l.service || "—"}</td>
                    <td>{l.dateDeclaration ? formatDateTime(l.dateDeclaration) : "—"}</td>
                  </tr>
                ))}
                {filtres.length === 0 && (
                  <tr><td colSpan={4} className="sbl-none">{t("stats_board.no_match", "Aucun linge ne correspond aux filtres.")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <small className="sbl-count">{t("stats_board.shown", "{{n}} affiché(s) sur {{total}}", { n: filtres.length, total })}</small>
        </>
      )}
    </div>
  );
}

// ─── Linges en réclamation ────────────────────────────────────────────────
export function DetailLingesReclames({ donnees, onNaviguer }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const aller = (url) => { onNaviguer?.(); navigate(url); };
  const [type, setType] = useState("all");
  const [categorie, setCategorie] = useState("all");
  const [recherche, setRecherche] = useState("");

  const lignes = useMemo(() => donnees?.reclamations || [], [donnees]);
  const total = donnees?.total ?? lignes.length;
  const parType = Object.entries(donnees?.parType || {}).sort((a, b) => b[1] - a[1]);
  const sansEtagere = Number(donnees?.horsServiceSansEtagere) || 0;
  const libelleType = (k) => t(`reclamations.types.${k}`, k);
  const categoriesPresentes = CATEGORIES_LINGE.filter((c) => lignes.some((l) => l.categorie === c));

  const filtres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return lignes.filter((r) => (type === "all" || (r.type || "AUTRE") === type)
      && (categorie === "all" || r.categorie === categorie)
      && contient([r.codeBarre, r.description, r.declarant, r.etagere], q));
  }, [lignes, type, categorie, recherche]);

  return (
    <div className="sbl">
      {sansEtagere > 0 && (
        <button type="button" className="sbl-alert" onClick={() => aller("/etageres")}>
          <TriangleAlert size={16} />
          <span>
            {t("stats_board.out_of_service_no_shelf", "{{count}} linge(s) hors service sans étagère : créez ou libérez une étagère « hors service ».", { count: sansEtagere })}
          </span>
        </button>
      )}

      {total === 0 ? (
        <div className="sb-ok"><CheckCircle2 size={28} /><strong>{t("stats_board.no_claims", "Aucune réclamation en cours")}</strong></div>
      ) : (
        <>
          <Repartition
            entrees={parType}
            total={total}
            actif={type}
            onChoisir={setType}
            couleur={(k) => COULEURS_TYPE[k] || "#64748b"}
            libelle={libelleType}
          />
          <div className="sbl-filters">
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label={t("common.type", "Type")}>
              <option value="all">{t("stats_board.all_types", "Tous les types")}</option>
              {parType.map(([k]) => <option key={k} value={k}>{libelleType(k)}</option>)}
            </select>
            <select value={categorie} onChange={(e) => setCategorie(e.target.value)} aria-label={t("linge.category", "Catégorie")}>
              <option value="all">{t("stats_board.all_categories", "Toutes les catégories")}</option>
              {categoriesPresentes.map((c) => <option key={c} value={c}>{t(`categories.${c}`, c)}</option>)}
            </select>
            <ChampRecherche value={recherche} onChange={setRecherche} placeholder={t("stats_board.search_claim", "Code-barres, déclarant, étagère…")} />
          </div>
          <div className="sbl-table">
            <table>
              <thead>
                <tr>
                  <th>{t("common.type", "Type")}</th>
                  <th>{t("etageres.barcode", "Code-barres")}</th>
                  <th>{t("linge.category", "Catégorie")}</th>
                  <th>{t("stats_board.reporter", "Déclarant")}</th>
                  <th>{t("etageres.shelf", "Étagère")}</th>
                </tr>
              </thead>
              <tbody>
                {filtres.map((r) => (
                  <tr key={r.reclamationId ?? r.codeBarre} onClick={() => aller(`/tracking?code=${encodeURIComponent(r.codeBarre)}`)} title={r.description || t("bacs.history", "Historique")}>
                    <td><span className="sbl-type" style={{ "--c": COULEURS_TYPE[r.type] || "#64748b" }}><i />{libelleType(r.type || "AUTRE")}</span></td>
                    <td><code>{r.codeBarre || "—"}</code></td>
                    <td><Categorie cle={r.categorie} t={t} /></td>
                    <td>{r.declarant || "—"}</td>
                    <td>
                      {r.etagere ? (
                        <span className="sbl-shelf"><Archive size={12} />{r.etagere}</span>
                      ) : r.etatLinge === "HORS_SERVICE" ? (
                        <span className="sbl-shelf is-missing">{t("stats_board.no_shelf", "Sans étagère")}</span>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
                {filtres.length === 0 && (
                  <tr><td colSpan={5} className="sbl-none">{t("stats_board.no_match_claims", "Aucune réclamation ne correspond aux filtres.")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <small className="sbl-count">{t("stats_board.shown", "{{n}} affiché(s) sur {{total}}", { n: filtres.length, total })}</small>
        </>
      )}
    </div>
  );
}

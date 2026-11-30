import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertCircle, Loader2, Truck, PackageCheck, ListFilter, WashingMachine, Wind, Layers, Warehouse, Send, Circle, Handshake } from "lucide-react";
import { useAuth } from "../../../constants/AuthContext";
import BadgeAcces from "./BadgeAcces";
import {
  chargerParcours, codeEtape, estActive, idsSuivantes, nomEtape, routeEtape,
} from "../../../services/processusService";
import "./Processus.css";

const LARGEUR = 260;
const HAUTEUR = 58;
const ECART = 30;
const COLONNES = 100;
const MARGE = 96;
const PAD_ZONE = 30;
const ECHELLE_MAX = 1.15;
const COULEUR_FLECHE = "#a855f7";

const ICONES_ETAPES = {
  COLLECTE: Truck,
  RECEPTION: PackageCheck,
  TRI: ListFilter,
  LAVAGE: WashingMachine,
  SECHAGE: Wind,
  PLIAGE: Layers,
  STOCKAGE: Warehouse,
  LIVRAISON: Handshake,
  DISTRIBUTION: Send,
};

// Coloration « par étape » : une couleur fixe par code d'étape, sinon une couleur de la palette
const COULEURS_ETAPES = {
  COLLECTE: "#f97316",
  RECEPTION: "#eab308",
  TRI: "#ef4444",
  LAVAGE: "#3b82f6",
  SECHAGE: "#06b6d4",
  PLIAGE: "#8b5cf6",
  STOCKAGE: "#22c55e",
  DISTRIBUTION: "#ec4899",
};
const PALETTE = ["#f97316", "#3b82f6", "#22c55e", "#8b5cf6", "#ec4899", "#06b6d4", "#eab308", "#ef4444", "#14b8a6", "#6366f1"];
const CLE_MODE_COULEUR = "processus.modeCouleur";

const couleurEtape = (e, index) => COULEURS_ETAPES[codeEtape(e)] || PALETTE[index % PALETTE.length];

// Mélange une couleur hex avec du blanc (t > 0) ou du noir (t < 0)
const nuance = (hex, t) => {
  const n = parseInt(hex.slice(1), 16);
  const cible = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  const canal = (v) => Math.round(v + (cible - v) * k);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(canal);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
};

const varsCouleur = (c) => ({
  "--c-clair": nuance(c, 0.45),
  "--c-base": c,
  "--c-fonce": nuance(c, -0.2),
  "--c-ombre": nuance(c, -0.4),
  "--c-glow": `${c}61`,
});

// Zone sale : du ramassage du linge sale jusqu'au lavage ; tout le reste est en zone propre
const CODES_ZONE_SALE = new Set(["COLLECTE", "RECEPTION", "TRI", "LAVAGE"]);

// Une étape au code inconnu placée avant la dernière étape sale reste en zone sale
function repartir(etapes) {
  let derniereSale = -1;
  etapes.forEach((e, i) => { if (CODES_ZONE_SALE.has(codeEtape(e))) derniereSale = i; });
  const sale = [];
  const propre = [];
  etapes.forEach((e, i) => (CODES_ZONE_SALE.has(codeEtape(e)) || i < derniereSale ? sale : propre).push(e));
  return { sale, propre };
}

// Même disposition en boucle : la zone sale descend à droite, la zone propre remonte à gauche
function disposer(etapes) {
  const { sale: droite, propre: gauche } = repartir(etapes);
  const lignes = Math.max(droite.length, gauche.length, 1);
  const pos = new Map();
  droite.forEach((e, i) => pos.set(e.id, { x: LARGEUR + COLONNES, y: MARGE + i * (HAUTEUR + ECART), col: "droite", ligne: i }));
  gauche.forEach((e, j) => {
    const ligne = gauche.length - 1 - j;
    pos.set(e.id, { x: 0, y: MARGE + ligne * (HAUTEUR + ECART), col: "gauche", ligne });
  });
  return { pos, lignes, droite, gauche };
}

function liens(etapes) {
  const res = [];
  // Les identifiants des étapes suivantes peuvent arriver en texte : comparaison en chaîne
  const parId = new Map(etapes.map((x) => [String(x.id), x.id]));
  etapes.forEach((e, i) => {
    const cibles = idsSuivantes(e).map((id) => parId.get(String(id))).filter((id) => id != null && id !== e.id);
    if (!cibles.length && etapes[i + 1]) cibles.push(etapes[i + 1].id);
    cibles.forEach((id) => res.push([e.id, id]));
  });
  return res;
}

function tracer(a, b, lignes) {
  const cx = (p) => p.x + LARGEUR / 2;
  const bas = MARGE + lignes * HAUTEUR + (lignes - 1) * ECART;
  if (a.col === b.col) {
    if (Math.abs(a.ligne - b.ligne) === 1) {
      const versHaut = b.y < a.y;
      return versHaut
        ? `M ${cx(a)} ${a.y} L ${cx(b)} ${b.y + HAUTEUR + 2}`
        : `M ${cx(a)} ${a.y + HAUTEUR} L ${cx(b)} ${b.y - 2}`;
    }
    const cote = a.col === "gauche" ? a.x - 36 : a.x + LARGEUR + 36;
    const sx = a.col === "gauche" ? a.x : a.x + LARGEUR;
    return `M ${sx} ${a.y + HAUTEUR / 2} L ${cote} ${a.y + HAUTEUR / 2} L ${cote} ${b.y + HAUTEUR / 2} L ${sx + (a.col === "gauche" ? -2 : 2)} ${b.y + HAUTEUR / 2}`;
  }
  if (a.col === "gauche") {
    const haut = MARGE / 2;
    return `M ${cx(a)} ${a.y} L ${cx(a)} ${haut + 12} Q ${cx(a)} ${haut} ${cx(a) + 14} ${haut} L ${cx(b) - 14} ${haut} Q ${cx(b)} ${haut} ${cx(b)} ${haut + 12} L ${cx(b)} ${b.y - 2}`;
  }
  const bord = bas + MARGE / 2;
  return `M ${cx(a)} ${a.y + HAUTEUR} L ${cx(a)} ${bord - 12} Q ${cx(a)} ${bord} ${cx(a) - 14} ${bord} L ${cx(b) + 14} ${bord} Q ${cx(b)} ${bord} ${cx(b)} ${bord - 12} L ${cx(b)} ${b.y + HAUTEUR + 2}`;
}

// Transition douce entre écrans quand le navigateur la supporte
const transition = (fn) => (document.startViewTransition ? document.startViewTransition(fn) : fn());

export default function Processus({ kiosque = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { auth, admin, hasPrivilege } = useAuth();
  const [etapes, setEtapes] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);
  const [cible, setCible] = useState(null);
  const [modeCouleur, setModeCouleur] = useState(() => localStorage.getItem(CLE_MODE_COULEUR) || "circuit");
  const parEtape = modeCouleur === "etape";
  const boutons = useRef(new Map());
  const conteneur = useRef(null);
  const [dispo, setDispo] = useState(0);

  // Largeur disponible : le plan s'adapte à l'écran (réduit sur tablette, légèrement agrandi sur grand écran)
  useLayoutEffect(() => {
    const el = conteneur.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entree]) => setDispo(entree.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const changerModeCouleur = (mode) => {
    setModeCouleur(mode);
    localStorage.setItem(CLE_MODE_COULEUR, mode);
  };

  const couleurDe = useCallback((e) => couleurEtape(e, etapes.findIndex((x) => x.id === e.id)), [etapes]);

  useEffect(() => {
    let vivant = true;
    chargerParcours()
      .then((l) => { if (vivant) setEtapes(l); })
      .catch((e) => { if (vivant) setErreur(e.message); })
      .finally(() => { if (vivant) setChargement(false); });
    return () => { vivant = false; };
  }, []);

  // En mode kiosque, le privilège est contrôlé après le badge
  const autorisee = useCallback((e) => kiosque || !e.privilegeRequis || hasPrivilege(e.privilegeRequis), [kiosque, hasPrivilege]);

  // Session badge : la liste « etapes » de la réponse donne les étapes habilitées
  const nonHabilitee = useCallback((e) => {
    const liste = auth?.etapes;
    if (auth?.mode !== "badge" || admin || !Array.isArray(liste)) return false;
    return !liste.some((x) => String(x.id) === String(e.id));
  }, [auth, admin]);

  const avertirHabilitation = useCallback((e) => {
    const liste = auth?.etapes;
    if (admin || !Array.isArray(liste) || (liste.length === 0 && auth?.mode !== "badge")) return;
    if (!liste.some((x) => x.id === e.id)) {
      toast.warning(`Vous n'êtes pas habilité pour l'étape ${nomEtape(e)}`);
    }
  }, [auth, admin]);

  const aller = useCallback((e) => {
    const route = routeEtape(e);
    if (!route) {
      toast.error(t("processus.no_route", "Aucun écran associé à l'étape {{nom}}", { nom: nomEtape(e) }));
      return;
    }
    if (kiosque) {
      setCible({ etape: e, origine: boutons.current.get(e.id)?.getBoundingClientRect() || null });
      return;
    }
    avertirHabilitation(e);
    navigate(route);
  }, [navigate, avertirHabilitation, t, kiosque]);

  const ouvrirEtape = useCallback((e) => {
    const route = routeEtape(e);
    if (route) transition(() => navigate(route));
  }, [navigate]);

  const { pos, lignes, droite, gauche } = useMemo(() => disposer(etapes), [etapes]);
  const aretes = useMemo(() => liens(etapes), [etapes]);

  const largeur = LARGEUR * 2 + COLONNES;
  const hauteurBoites = lignes * HAUTEUR + (lignes - 1) * ECART;
  const hauteur = MARGE * 2 + hauteurBoites;
  const centreG = LARGEUR / 2;
  const centreD = LARGEUR + COLONNES + LARGEUR / 2;
  const largeurTotale = largeur + PAD_ZONE * 2 + 40;
  const echelle = dispo > 0 ? Math.min(ECHELLE_MAX, dispo / largeurTotale) : 1;
  const estSale = (e) => droite.some((x) => x.id === e.id);

  const bouton = (e) => {
    const p = pos.get(e.id);
    const active = estActive(e);
    const permis = autorisee(e);
    const clic = active && permis;
    const sale = estSale(e);
    const Icone = ICONES_ETAPES[codeEtape(e)] || Circle;
    const choisie = cible?.etape.id === e.id;
    const horsHabilitation = nonHabilitee(e);
    const info = !active ? t("processus.inactive", "Cette étape est désactivée")
      : !permis ? t("processus.missing_privilege", "Privilège manquant")
      : horsHabilitation ? t("processus.not_habilitated", "Agent connecté non habilité pour cette étape")
      : undefined;
    return (
      <button
        key={e.id}
        type="button"
        ref={(el) => { if (el) boutons.current.set(e.id, el); else boutons.current.delete(e.id); }}
        className={`prc-step ${parEtape ? "is-couleur" : sale ? "is-sale" : "is-propre"} ${clic ? "" : "is-locked"} ${active ? "" : "is-inactive"} ${horsHabilitation ? "is-non-habilite" : ""} ${choisie ? "is-selected" : ""}`}
        style={{ left: p.x, top: p.y, width: LARGEUR, height: HAUTEUR, "--i": e.ordre ?? 0, ...(parEtape ? varsCouleur(couleurDe(e)) : {}) }}
        title={info}
        aria-disabled={!clic}
        onClick={() => { if (clic) aller(e); }}
      >
        <span className="prc-step__icon" aria-hidden="true"><Icone size={18} /></span>
        <span className="prc-step__label">{nomEtape(e)}</span>
      </button>
    );
  };

  return (
    <div ref={conteneur} className={`prc ${kiosque ? "is-kiosque" : ""}`}>
      {chargement ? (
        <div className="prc-msg"><Loader2 size={20} className="animate-spin" /> {t("common.loading", "Chargement…")}</div>
      ) : erreur ? (
        <div className="prc-msg is-error" role="alert"><AlertCircle size={18} /> {erreur}</div>
      ) : etapes.length === 0 ? (
        <div className="prc-msg">{t("common.no_data", "Aucune donnée")}</div>
      ) : (
        <div className="prc-echelle" style={{ width: (largeur + PAD_ZONE * 2) * echelle, height: hauteur * echelle }}>
        <div className={`prc-board ${cible ? "has-selection" : ""}`} style={{ width: largeur, height: hauteur, left: PAD_ZONE * echelle, transform: `scale(${echelle})` }}>
          <div
            className="prc-zone"
            style={{ left: -PAD_ZONE, top: MARGE / 2 - 14, width: largeur + PAD_ZONE * 2, height: hauteurBoites + MARGE + 28 }}
          >
            <span>{t("buanderie.title", "Buanderie")}</span>
          </div>
          <span className="prc-zone-tag is-propre" style={{ left: centreG, top: MARGE - 30 }}>{t("tracking.zone_propre", "Zone propre")}</span>
          <span className="prc-zone-tag is-sale" style={{ left: centreD, top: MARGE - 30 }}>{t("tracking.zone_sale", "Zone sale")}</span>
          <svg className="prc-links" width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} aria-hidden="true">
            <defs>
              <marker id="prc-pointe" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={COULEUR_FLECHE} />
              </marker>
            </defs>
            {aretes.map(([de, vers]) => {
              const a = pos.get(de);
              const b = pos.get(vers);
              if (!a || !b) return null;
              return <path key={`${de}-${vers}`} d={tracer(a, b, lignes)} className="prc-flow" stroke={COULEUR_FLECHE} strokeWidth="2.5" fill="none" strokeLinecap="round" markerEnd="url(#prc-pointe)" />;
            })}
          </svg>
          {[...gauche, ...droite].map(bouton)}
        </div>
        </div>
      )}

      <div className="prc-legend">
        {!parEtape && (
          <>
            <span><i className="is-sale" /> {t("buanderie.circuit_sale", "Circuit sale")}</span>
            <span><i className="is-propre" /> {t("buanderie.circuit_propre", "Circuit propre")}</span>
          </>
        )}
        <div className="prc-mode" role="group" aria-label={t("processus.coloration", "Coloration")}>
          <button type="button" className={!parEtape ? "is-on" : ""} aria-pressed={!parEtape} onClick={() => changerModeCouleur("circuit")}>
            {t("processus.couleur_circuit", "Couleur par circuit")}
          </button>
          <button type="button" className={parEtape ? "is-on" : ""} aria-pressed={parEtape} onClick={() => changerModeCouleur("etape")}>
            <i className="is-arc" /> {t("processus.couleur_etape", "Couleur par étape")}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {cible && (
          <BadgeAcces
            key={cible.etape.id}
            etape={cible.etape}
            origine={cible.origine}
            ton={estSale(cible.etape) ? "sale" : "propre"}
            couleur={parEtape ? couleurDe(cible.etape) : null}
            Icone={ICONES_ETAPES[codeEtape(cible.etape)] || Circle}
            onClose={() => setCible(null)}
            onAutorise={ouvrirEtape}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

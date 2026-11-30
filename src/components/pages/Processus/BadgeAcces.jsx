import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { X, Loader2, CheckCircle2, AlertCircle, ArrowRight, ShieldCheck, Circle } from "lucide-react";
import { useAuth } from "../../../constants/AuthContext";
import { getSetting, bipScan } from "../../../utils/appSettings";
import { nomEtape } from "../../../services/processusService";
import "./BadgeAcces.css";

const PLEIN_ACCES = ["ADMIN", "ALL"];

const nomAgent = (a) =>
  a?.agent?.nomPrenom
  || [a?.agent?.prenom, a?.agent?.nom].filter(Boolean).join(" ")
  || a?.login
  || "";

const normaliser = (v) => v.trim().replace(/\s/g, "").toUpperCase();

// Privilège bloquant. L'habilitation à l'étape est contrôlée par le serveur pour le badge (etapeId) ;
// pour une session login/mot de passe, elle reste un simple avertissement.
function controler(authData, etape) {
  const privileges = Array.isArray(authData?.privileges) ? authData.privileges : [];
  const admin = authData?.admin === true || privileges.some((p) => PLEIN_ACCES.includes(p));
  if (!admin && etape.privilegeRequis && !privileges.includes(etape.privilegeRequis)) {
    return { refus: `Accès refusé : vous n'êtes pas habilité à l'étape « ${nomEtape(etape)} ». Contactez votre responsable.` };
  }
  const liste = authData?.etapes;
  if (authData?.mode !== "badge" && !admin && Array.isArray(liste) && liste.length > 0 && !liste.some((x) => x.id === etape.id)) {
    toast.warning(`Vous n'êtes pas habilité pour l'étape ${nomEtape(etape)}`);
  }
  return { ok: true };
}

/**
 * Panneau d'identification par badge, ouvert depuis l'étape cliquée.
 * Il « sort » de la pastille de l'étape puis s'y replie à la fermeture.
 * changement = true : bouton « Changer d'agent » d'un écran déjà ouvert (pas de « Continuer en tant que »).
 */
export default function BadgeAcces({ etape, origine, ton = "propre", couleur = null, Icone = Circle, onClose, onAutorise, changement = false }) {
  const navigate = useNavigate();
  const { auth, loginWithBadge } = useAuth();
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState("scan"); // scan | loading | ok | erreur
  const [message, setMessage] = useState("");
  const [secousse, setSecousse] = useState(0);
  const inputRef = useRef(null);
  const occupe = phase === "loading" || phase === "ok";

  const depart = (() => {
    if (!origine || typeof window === "undefined") return { x: 0, y: 40, scale: 0.92 };
    return {
      x: origine.left + origine.width / 2 - window.innerWidth / 2,
      y: origine.top + origine.height / 2 - window.innerHeight / 2,
      scale: 0.25,
    };
  })();

  const focus = useCallback(() => {
    if (!occupe) inputRef.current?.focus({ preventScroll: true });
  }, [occupe]);

  useEffect(() => {
    const id = setTimeout(focus, 260);
    return () => clearTimeout(id);
  }, [focus]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !occupe) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [occupe, onClose]);

  const echec = useCallback((texte) => {
    setPhase("erreur");
    setMessage(texte);
    setSecousse((n) => n + 1);
    setCode("");
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 60);
  }, []);

  const reussir = useCallback((authData) => {
    setPhase("ok");
    setMessage(nomAgent(authData));
    setTimeout(() => onAutorise(etape), 950);
  }, [etape, onAutorise]);

  const identifier = useCallback(async (brut) => {
    const badge = normaliser(brut);
    if (!badge || occupe) return;
    setPhase("loading");
    setMessage("");
    try {
      // Uniquement POST /login/badge?codeBarre=…&etapeId=… : le serveur décide (habilitation à l'étape),
      // aucun contrôle de privilèges LIG ici. Son message d'erreur est affiché tel quel.
      const authData = await loginWithBadge(badge, etape.id, etape.nom || etape.libelle);
      reussir(authData);
    } catch (err) {
      echec(err?.message || "Badge invalide");
    }
  }, [occupe, loginWithBadge, etape, echec, reussir]);

  // Lecteur code-barres : saisie rapide puis pause → soumission automatique
  useEffect(() => {
    if (occupe || normaliser(code).length < 4) return undefined;
    const id = setTimeout(() => { bipScan(); identifier(code); }, Number(getSetting("scan.delayMs")) || 450);
    return () => clearTimeout(id);
  }, [code, occupe, identifier]);

  const continuer = () => {
    // Session badge : on revalide côté serveur pour cette étape
    if (auth?.mode === "badge" && auth.codeBarre) { identifier(String(auth.codeBarre)); return; }
    const res = controler(auth, etape);
    if (res.refus) { echec(res.refus); return; }
    reussir(auth);
  };

  const soumettre = (e) => {
    e.preventDefault();
    if (code.trim()) { bipScan(); identifier(code); }
  };

  const connecte = !changement && !!auth?.token && phase !== "ok";

  return (
    <motion.div
      className="bda-backdrop"
      data-modal="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25, delay: 0.05 } }}
      onMouseDown={(e) => { if (e.target === e.currentTarget && !occupe) onClose(); }}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby="bda-titre"
        className={`bda is-${ton} is-${phase}`}
        style={couleur ? { "--bda-from": couleur, "--bda-mid": couleur, "--bda-to": couleur, "--bda-glow": `${couleur}4d` } : undefined}
        initial={{ opacity: 0, ...depart }}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
        exit={{ opacity: 0, ...depart, transition: { duration: 0.28, ease: [0.4, 0, 0.2, 1] } }}
        transition={{ type: "spring", stiffness: 260, damping: 26, mass: 0.9 }}
        onClick={focus}
      >
        <motion.div
          key={secousse}
          className="bda__inner"
          animate={secousse ? { x: [0, -12, 10, -7, 5, 0] } : {}}
          transition={{ duration: 0.42 }}
        >
          <header className="bda__head">
            <span className="bda__head-icon" aria-hidden="true"><Icone size={22} /></span>
            <div className="bda__head-text">
              <span className="bda__eyebrow">
                {etape.ordre != null && <>Étape {etape.ordre} · </>}
                {ton === "sale" ? "Circuit sale" : "Circuit propre"}
              </span>
              <h2 id="bda-titre">{nomEtape(etape)}</h2>
            </div>
            <button type="button" className="bda__close" onClick={onClose} disabled={occupe} aria-label="Fermer">
              <X size={18} />
            </button>
          </header>

          <div className="bda__body">
            <div className="bda__visuel" aria-hidden="true">
              {phase === "ok" ? (
                <motion.span className="bda__succes" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 18 }}>
                  <CheckCircle2 size={54} strokeWidth={2.2} />
                </motion.span>
              ) : (
                <div className={`bda__carte ${phase === "loading" ? "is-lecture" : ""}`}>
                  <span className="bda__puce" />
                  <span className="bda__ligne" />
                  <span className="bda__ligne is-courte" />
                  <span className="bda__barres">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ width: i % 3 === 0 ? 3 : 1.5 }} />)}</span>
                  <span className="bda__laser" />
                </div>
              )}
            </div>

            {phase === "ok" ? (
              <motion.div className="bda__bienvenue" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
                <strong>Bonjour{message ? `, ${message}` : ""}</strong>
                <span>Ouverture de l'étape {nomEtape(etape)}…</span>
                <i className="bda__progress" />
              </motion.div>
            ) : (
              <>
                <p className="bda__consigne">{changement ? "Scannez le badge du nouvel agent" : "Scannez votre badge pour commencer"}</p>
                <form className="bda__form" onSubmit={soumettre}>
                  <div className={`bda__champ ${phase === "erreur" ? "is-erreur" : ""}`}>
                    <ShieldCheck size={20} className="bda__champ-icon" aria-hidden="true" />
                    <input
                      ref={inputRef}
                      type="text"
                      inputMode="none"
                      autoComplete="off"
                      spellCheck={false}
                      value={code}
                      disabled={phase === "loading"}
                      placeholder="En attente du badge…"
                      aria-label="Code du badge"
                      onChange={(e) => { setCode(e.target.value); if (phase === "erreur") setPhase("scan"); }}
                      onBlur={() => setTimeout(focus, 80)}
                    />
                    {phase === "loading"
                      ? <Loader2 size={20} className="bda__champ-etat animate-spin" />
                      : <span className="bda__pulse" aria-hidden="true" />}
                  </div>
                </form>
                <div className={`bda__statut ${phase === "erreur" ? "is-erreur" : ""}`} role="status" aria-live="polite">
                  {phase === "loading" && "Identification en cours…"}
                  {phase === "erreur" && <><AlertCircle size={16} /> {message}</>}
                </div>
              </>
            )}
          </div>

          {phase !== "ok" && (
            <footer className="bda__foot">
              {connecte ? (
                <button type="button" className="bda__continuer" onClick={continuer} disabled={occupe}>
                  Continuer en tant que <strong>{nomAgent(auth)}</strong> <ArrowRight size={16} />
                </button>
              ) : <span />}
              {!changement && (
                <button type="button" className="bda__lien" onClick={() => navigate("/auth")} disabled={occupe}>
                  Connexion par identifiant
                </button>
              )}
            </footer>
          )}
        </motion.div>
      </motion.section>
    </motion.div>
  );
}

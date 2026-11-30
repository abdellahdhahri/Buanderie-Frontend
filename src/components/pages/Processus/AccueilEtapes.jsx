import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldUser, LayoutDashboard } from "lucide-react";
import { useAuth } from "../../../constants/AuthContext";
import { useEstablishment } from "../../../hooks/useEstablishment";
import { DEFAULT_LOGO } from "../../../services/establishmentService";
import Processus from "./Processus";
import "./Processus.css";
import "./AccueilEtapes.css";

function Horloge() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="acc-clock">
      <strong>{now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</strong>
      <span>{now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</span>
    </div>
  );
}

/** Écran par défaut, ouvert à tous : choix de l'étape puis identification par badge. */
export default function AccueilEtapes() {
  const navigate = useNavigate();
  const establishment = useEstablishment();
  const { auth, admin } = useAuth();
  const responsable = admin || auth?.privileges?.some((p) => p === "ADMIN" || p === "ALL");

  return (
    <div className="acc">
      <header className="acc-top">
        <div className="acc-brand">
          <img
            src={establishment.logo || DEFAULT_LOGO}
            alt=""
            onError={(e) => { if (!e.currentTarget.src.endsWith(DEFAULT_LOGO)) e.currentTarget.src = DEFAULT_LOGO; }}
          />
          <div>
            <strong>{establishment.nomApplication || "Buanderie"}</strong>
            {establishment.raisonSociale && <span>{establishment.raisonSociale}</span>}
          </div>
        </div>
        <Horloge />
        {responsable ? (
          <button type="button" className="acc-admin" onClick={() => navigate("/")}>
            <LayoutDashboard size={17} /> <span>Tableau de bord</span>
          </button>
        ) : (
          <button type="button" className="acc-admin" onClick={() => navigate("/auth")}>
            <ShieldUser size={17} /> <span>Espace administrateur</span>
          </button>
        )}
      </header>

      <main className="acc-main">
        <Processus kiosque />
      </main>
    </div>
  );
}

import React, { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { UserRoundCog } from "lucide-react";
import { useAuth } from "../../constants/AuthContext";
import BadgeAcces from "../pages/Processus/BadgeAcces";
import { nomEtape, routeEtape } from "../../services/processusService";

/**
 * « Changer d'agent » : visible pour une session ouverte par badge sur une étape.
 * Redemande le scan du badge avec le même etapeId ; sans nouveau badge, l'agent est vidé
 * et on revient au choix de l'étape.
 */
export default function ChangerAgent() {
  const navigate = useNavigate();
  const { auth, logout } = useAuth();
  const [ouvert, setOuvert] = useState(false);

  const etape = auth?.etape;
  if (auth?.mode !== "badge" || !etape?.id) return null;

  const fermer = async () => {
    setOuvert(false);
    await logout();
    navigate("/etapes", { replace: true });
  };

  // Rechargement complet : chaque écran relit l'agent identifié au montage
  const autorise = (e) => {
    window.location.assign(routeEtape(e) || window.location.pathname);
  };

  return (
    <>
      <button
        type="button"
        className="user-btn"
        onClick={() => setOuvert(true)}
        title={`Changer d'agent — ${nomEtape(etape)}`}
      >
        <UserRoundCog size={16} />
        <span className="user-btn__name">Changer d'agent</span>
      </button>
      <AnimatePresence>
        {ouvert && (
          <BadgeAcces
            etape={etape}
            changement
            onClose={fermer}
            onAutorise={autorise}
          />
        )}
      </AnimatePresence>
    </>
  );
}

import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Archive, History, Loader2, MapPin, ScanSearch, TriangleAlert, Warehouse, X } from "lucide-react";
import { localiserLingeComplet } from "../../services/localisationLingeService";
import { libelleEtagere, occupationTexte } from "../../services/etagereService";
import "./LocaliserLingeRapide.css";

/**
 * Champ « Localiser un linge » de la barre supérieure : on scanne ou on saisit
 * le code (code-barres ou RFID), on affiche le service, l'étagère, l'arsenal et l'état.
 */
export default function LocaliserLingeRapide() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [valeur, setValeur] = useState("");
  const [etat, setEtat] = useState(null); // { loading } | { data } | { error }
  const boiteRef = useRef(null);
  const ouvert = etat !== null;

  useEffect(() => {
    if (!ouvert) return undefined;
    const fermerDehors = (e) => boiteRef.current && !boiteRef.current.contains(e.target) && setEtat(null);
    const fermerEchap = (e) => e.key === "Escape" && setEtat(null);
    document.addEventListener("mousedown", fermerDehors);
    document.addEventListener("keydown", fermerEchap);
    return () => {
      document.removeEventListener("mousedown", fermerDehors);
      document.removeEventListener("keydown", fermerEchap);
    };
  }, [ouvert]);

  const rechercher = async (e) => {
    e.preventDefault();
    const code = valeur.trim();
    if (!code) return;
    setEtat({ loading: true, code });
    try {
      setEtat({ data: await localiserLingeComplet(code) });
      setValeur("");
    } catch (err) {
      setEtat({ error: err.message, code });
    }
  };

  const aller = (url) => { setEtat(null); navigate(url); };
  const data = etat?.data;

  return (
    <div className="llr" ref={boiteRef}>
      <form className="llr-form" onSubmit={rechercher} role="search">
        <ScanSearch size={16} className="llr-form__icon" aria-hidden="true" />
        <input
          value={valeur}
          onChange={(e) => setValeur(e.target.value)}
          placeholder={t("localiser.placeholder", "Localiser un linge…")}
          aria-label={t("localiser.placeholder", "Localiser un linge")}
          autoComplete="off"
        />
        {valeur && (
          <button type="button" className="llr-form__clear" onClick={() => setValeur("")} aria-label={t("common.clear", "Effacer")}>
            <X size={14} />
          </button>
        )}
      </form>

      {ouvert && (
        <div className="llr-pop" role="dialog" aria-label={t("localiser.title", "Localisation du linge")}>
          {etat.loading && (
            <div className="llr-pop__msg"><Loader2 size={16} className="animate-spin" /> {t("common.loading", "Chargement…")}</div>
          )}
          {etat.error && (
            <div className="llr-pop__msg llr-pop__msg--err"><TriangleAlert size={16} /> {etat.error}</div>
          )}
          {data && (
            <>
              <header className="llr-pop__head">
                <code>{data.codeBarre}</code>
                {data.categorie && <span className="llr-tag">{t(`categories.${data.categorie}`, data.categorie)}</span>}
                {data.etat && <span className="llr-tag llr-tag--etat">{t(`linge_etat.${data.etat}`, data.etat)}</span>}
              </header>
              <dl className="llr-pop__list">
                <div>
                  <dt><MapPin size={14} /> {t("linge.service", "Service")}</dt>
                  <dd>{data.service || "—"}</dd>
                </div>
                <div>
                  <dt><Archive size={14} /> {t("etageres.shelf", "Étagère")}</dt>
                  <dd>
                    {data.etagere ? (
                      <>
                        <strong>{libelleEtagere(data.etagere)}</strong>
                        <small>{occupationTexte(data.etagere)}</small>
                      </>
                    ) : t("linge.storage.none", "Non rangé")}
                  </dd>
                </div>
                <div>
                  <dt><Warehouse size={14} /> {t("stockageArsenal.arsenal", "Arsenal")}</dt>
                  <dd>
                    {data.arsenal ? (
                      <>
                        <strong>{data.arsenal.arsenal || `#${data.arsenal.arsenalID}`}</strong>
                        {data.arsenal.emplacement && <small>{data.arsenal.emplacement}</small>}
                      </>
                    ) : t("linge.storage.none", "Non rangé")}
                  </dd>
                </div>
              </dl>
              <footer className="llr-pop__actions">
                {data.etagere && (
                  <button type="button" onClick={() => aller(`/etageres?etagere=${data.etagere.id}`)}>
                    <Archive size={14} /> {t("linge.storage.see_content", "Voir le contenu")}
                  </button>
                )}
                <button type="button" onClick={() => aller(`/tracking?code=${encodeURIComponent(data.codeBarre)}`)}>
                  <History size={14} /> {t("bacs.history", "Historique")}
                </button>
              </footer>
            </>
          )}
        </div>
      )}
    </div>
  );
}

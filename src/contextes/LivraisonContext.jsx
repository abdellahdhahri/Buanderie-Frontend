import React, { createContext, useContext, useState, useCallback } from "react";
import { useModal } from "./ModalContext";

import { toast } from "sonner";
export const LivraisonContext = createContext();
export const useLivraison = () => useContext(LivraisonContext);

export function LivraisonProvider({ children }) {
  const { showAlert } = useModal();

  const [selectedIds, setSelectedIds] = useState([]);
  const [loading,     setLoading]     = useState(false);

  const toggleSelection    = useCallback((id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);
  const selectionnerTout   = useCallback((ids) => setSelectedIds(ids), []);
  const viderSelection     = useCallback(() => setSelectedIds([]), []);

  const scanLivraison = useCallback(async (code, getLingeByCode, updateLinge) => {
    const item = await getLingeByCode(code);
    if (!item) { showAlert("Introuvable", `❌ Code [${code}] inconnu.`, "error"); return; }


    setLoading(true);
    try {
      await updateLinge(item.id, { ...item, etat: "LIVRE" });
      toast.success("✅ Livré", { description: `${code} → LIVRE` });
    } catch (err) {
      showAlert("Erreur", err.message, "error");
    } finally { setLoading(false); }
  }, [showAlert]);

  const livrerSelection = useCallback(async (linges, updateLinge) => {
    if (!selectedIds.length) return;

    setLoading(true);
    try {
      await Promise.all(
        selectedIds.map(id => {
          const linge = linges.find(l => l.id === id);
          return linge ? updateLinge(id, { ...linge, etat: "LIVRE" }) : Promise.resolve();
        })
      );
      toast.success("✅ Livraison effectuée", { description: `${selectedIds.length} article(s) livrés` });
      setSelectedIds([]);
    } catch (err) {
      showAlert("Erreur", err.message, "error");
    } finally { setLoading(false); }
  }, [selectedIds, showAlert]);

  return (
    <LivraisonContext.Provider value={{
      selectedIds, loading,
      toggleSelection, selectionnerTout, viderSelection,
      scanLivraison, livrerSelection,
    }}>
      {children}
    </LivraisonContext.Provider>
  );
}

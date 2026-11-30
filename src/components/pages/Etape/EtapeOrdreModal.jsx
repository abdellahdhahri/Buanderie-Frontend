import React, { useMemo, useState } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp, GripVertical, Loader2 } from "lucide-react";
import { Modal, Button, Badge, Code } from "../../kit";
import "./EtapeOrdre.css";

const rangDe = (e) => (e.ordre === null || e.ordre === undefined || e.ordre === "" ? Number.MAX_SAFE_INTEGER : Number(e.ordre));

function Ligne({ etape, index, total, zoneVariant, onMove, disabled }) {
  const { t } = useTranslation();
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={etape}
      dragListener={false}
      dragControls={controls}
      className="eto-item"
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 28px rgba(15, 23, 42, .18)", zIndex: 2 }}
    >
      <button
        type="button"
        className="eto-grip"
        aria-label={t("etapes.drag_handle", "Glisser pour déplacer")}
        onPointerDown={(ev) => { if (!disabled) controls.start(ev); }}
        disabled={disabled}
      >
        <GripVertical size={18} />
      </button>
      <span className="eto-rang">{index + 1}</span>
      <span className="eto-nom">
        <strong>{etape.nom}</strong>
        {etape.codeBarre && <Code>{etape.codeBarre}</Code>}
      </span>
      <Badge variant={zoneVariant(etape.zone)}>{etape.zone || t("etapes.zone_undefined")}</Badge>
      <span className="eto-fleches">
        <button type="button" aria-label={t("etapes.move_up", "Monter")} disabled={disabled || index === 0} onClick={() => onMove(index, -1)}><ChevronUp size={16} /></button>
        <button type="button" aria-label={t("etapes.move_down", "Descendre")} disabled={disabled || index === total - 1} onClick={() => onMove(index, 1)}><ChevronDown size={16} /></button>
      </span>
    </Reorder.Item>
  );
}

export default function EtapeOrdreModal({ etapes, zoneVariant, onSave, onClose }) {
  const { t } = useTranslation();
  const initial = useMemo(() => [...etapes].sort((a, b) => rangDe(a) - rangDe(b)), [etapes]);
  const [liste, setListe] = useState(initial);
  const [saving, setSaving] = useState(false);

  const modifie = liste.some((e, i) => e.id !== initial[i]?.id);

  const deplacer = (index, sens) => setListe((l) => {
    const copie = [...l];
    const [e] = copie.splice(index, 1);
    copie.splice(index + sens, 0, e);
    return copie;
  });

  const enregistrer = async () => {
    setSaving(true);
    try {
      const ok = await onSave(liste);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      size="md"
      title={t("etapes.reorder_title", "Réorganiser l'ordre des étapes")}
      subtitle={t("etapes.reorder_hint", "Glissez les étapes par la poignée ou utilisez les flèches")}
      onClose={saving ? undefined : onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={() => setListe(initial)} disabled={saving || !modifie}>{t("common.reset", "Réinitialiser")}</Button>
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
          <Button onClick={enregistrer} disabled={saving || !modifie}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : null} {t("common.save")}
          </Button>
        </>
      )}
    >
      <Reorder.Group axis="y" values={liste} onReorder={setListe} className="eto-list">
        {liste.map((e, i) => (
          <Ligne key={e.id} etape={e} index={i} total={liste.length} zoneVariant={zoneVariant} onMove={deplacer} disabled={saving} />
        ))}
      </Reorder.Group>
    </Modal>
  );
}

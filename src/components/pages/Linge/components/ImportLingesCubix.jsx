import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import ImportCubixModal from "../../../ui/ImportCubixModal";
import { Button } from "../../../kit";
import { lingeImportService } from "../../../../services/lingeImportService";

export function ImportLingesCubix({ onClose, onImporte }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [importe, setImporte] = useState(false);
  return (
    <ImportCubixModal
      title={t("linge.import_cubix", "Importer depuis CUBIX")}
      fetchPage={lingeImportService.getAImporter}
      importer={lingeImportService.importer}
      onClose={onClose}
      onImporte={() => { setImporte(true); onImporte?.(); }}
      extra={importe && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
          <Button icon={<ClipboardCheck size={16} />} onClick={() => navigate("/linges/initialisation?nonInitialises=true")}>
            {t("linge.init.open_after_import", "Initialiser les linges importés")}
          </Button>
        </div>
      )}
    />
  );
}

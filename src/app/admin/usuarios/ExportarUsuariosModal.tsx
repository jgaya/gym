"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { downloadXlsxFile } from "@/lib/xlsx-export";
import { getUsuariosParaExportar } from "./actions";
import {
  USUARIO_EXPORT_GROUPS,
  UsuarioExportFieldKey,
  getAvailableFields,
  getDefaultSelectedFields,
} from "./exportConfig";

interface ExportarUsuariosModalProps {
  isOpen: boolean;
  onClose: () => void;
  isEntrenador?: boolean;
  activeFilters: {
    search: string;
    role: string;
    status: string;
    sucursalId: string;
  };
  hasActiveFilters: boolean;
}

export function ExportarUsuariosModal({
  isOpen,
  onClose,
  isEntrenador = false,
  activeFilters,
  hasActiveFilters,
}: ExportarUsuariosModalProps) {
  const availableFields = useMemo(
    () => getAvailableFields(isEntrenador),
    [isEntrenador]
  );

  const defaultFields = useMemo(
    () => getDefaultSelectedFields(isEntrenador),
    [isEntrenador]
  );

  const [selectedKeys, setSelectedKeys] = useState<Set<UsuarioExportFieldKey>>(
    () => new Set(defaultFields)
  );
  const [applyFilters, setApplyFilters] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setApplyFilters(false);
    }
  }, [isOpen]);

  const toggleField = (key: UsuarioExportFieldKey) => {
    setErrorMsg(null);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setErrorMsg(null);
    setSelectedKeys(new Set(availableFields.map((f) => f.key)));
  };

  const handleSelectDefaults = () => {
    setErrorMsg(null);
    setSelectedKeys(new Set(defaultFields));
  };

  const handleSelectNone = () => {
    setErrorMsg(null);
    setSelectedKeys(new Set());
  };

  const handleToggleGroup = (groupKeys: UsuarioExportFieldKey[]) => {
    setErrorMsg(null);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      const allSelected = groupKeys.every((k) => next.has(k));
      if (allSelected) {
        groupKeys.forEach((k) => next.delete(k));
      } else {
        groupKeys.forEach((k) => next.add(k));
      }
      return next;
    });
  };

  const handleDownload = async () => {
    if (selectedKeys.size === 0) {
      setErrorMsg("Seleccioná al menos un campo para exportar.");
      return;
    }

    setIsExporting(true);
    setErrorMsg(null);

    try {
      const result = await getUsuariosParaExportar(
        applyFilters ? activeFilters : undefined
      );

      if (!result.success || !result.usuarios) {
        setErrorMsg(result.error || "No se pudieron obtener los usuarios.");
        return;
      }

      if (result.usuarios.length === 0) {
        setErrorMsg("No hay usuarios para exportar con el criterio elegido.");
        return;
      }

      const chosenFields = availableFields.filter((f) => selectedKeys.has(f.key));
      const columns = chosenFields.map((f) => ({ header: f.label }));
      const rows = result.usuarios.map((user) =>
        chosenFields.map((f) => f.getValue(user))
      );

      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const dd = String(now.getDate()).padStart(2, "0");

      downloadXlsxFile(
        `Usuarios_GymMeraki_${yyyy}-${mm}-${dd}.xlsx`,
        "Usuarios",
        columns,
        rows
      );

      onClose();
    } catch (error) {
      console.error("Error exportando usuarios:", error);
      setErrorMsg("Ocurrió un error inesperado al generar el archivo Excel.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isExporting) onClose();
      }}
      maxWidth="3xl"
      title="Exportar Usuarios a Excel"
      description="Elegí qué campos querés incluir como columnas en el archivo .xlsx."
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isExporting}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleDownload}
            isLoading={isExporting}
            disabled={selectedKeys.size === 0 || isExporting}
          >
            {!isExporting && (
              <svg
                className="h-4 w-4"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3"
                />
              </svg>
            )}
            Descargar Excel ({selectedKeys.size})
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Barra de resumen y acciones rápidas */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3.5 py-2.5">
          <div className="text-xs text-content-muted">
            <span className="font-bold text-content">{selectedKeys.size}</span>{" "}
            de <span className="font-semibold text-content">{availableFields.length}</span>{" "}
            campos seleccionados
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleSelectAll}
              className="px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-hover text-xs font-semibold text-content transition-colors cursor-pointer"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={handleSelectDefaults}
              className="px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-hover text-xs font-semibold text-content transition-colors cursor-pointer"
            >
              Básicos
            </button>
            <button
              type="button"
              onClick={handleSelectNone}
              className="px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-hover text-xs font-semibold text-content-muted hover:text-content transition-colors cursor-pointer"
            >
              Ninguno
            </button>
          </div>
        </div>

        {/* Opción para aplicar filtros activos de la tabla */}
        {hasActiveFilters && (
          <label className="flex items-start gap-2.5 rounded-xl border border-primary/30 bg-primary/5 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={applyFilters}
              onChange={(e) => setApplyFilters(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer"
            />
            <span className="text-xs text-content leading-relaxed">
              <strong className="font-semibold">
                Aplicar solo los filtros actuales de la tabla
              </strong>{" "}
              <span className="text-content-muted">
                (si está desmarcado, se exportan todos los usuarios del gimnasio)
              </span>
            </span>
          </label>
        )}

        {/* Mensaje de error si ocurre */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400"
          >
            {errorMsg}
          </div>
        )}

        {/* Grupos de campos seleccionables */}
        <div className="space-y-4">
          {USUARIO_EXPORT_GROUPS.map((group) => {
            const groupFields = availableFields.filter(
              (f) => f.group === group.id
            );
            if (groupFields.length === 0) return null;

            const groupKeys = groupFields.map((f) => f.key);
            const selectedInGroup = groupKeys.filter((k) =>
              selectedKeys.has(k)
            ).length;
            const allGroupSelected = selectedInGroup === groupKeys.length;

            return (
              <div
                key={group.id}
                className="rounded-xl border border-border bg-background/30 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm">{group.icon}</span>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-content">
                      {group.title}
                    </h3>
                    <span className="text-[11px] text-content-muted font-medium">
                      ({selectedInGroup}/{groupKeys.length})
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleGroup(groupKeys)}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    {allGroupSelected ? "Quitar grupo" : "Marcar grupo"}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {groupFields.map((field) => {
                    const checked = selectedKeys.has(field.key);
                    return (
                      <label
                        key={field.key}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors cursor-pointer select-none ${
                          checked
                            ? "border-primary/50 bg-primary/10 text-content font-semibold"
                            : "border-border bg-surface text-content-muted hover:bg-surface-hover hover:text-content"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleField(field.key)}
                          className="h-3.5 w-3.5 rounded border-border accent-primary shrink-0 cursor-pointer"
                        />
                        <span className="truncate">{field.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

"use client";

import React, { useState, useEffect, useTransition, useCallback } from "react";
import { SearchBar } from "@/components/ui/SearchBar";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { UsuariosTable } from "./UsuariosTable";
import { UsuarioFormModal } from "./UsuarioFormModal";
import { ExportarUsuariosModal } from "./ExportarUsuariosModal";
import {
  UsuarioItem,
  getUsuarios,
  GetUsuariosResult,
} from "./actions";

interface PlanOption {
  id: number;
  nombre: string;
  diasPorSemana: number;
}

interface SucursalOption {
  id: number;
  barrio: string;
  direccion: string;
}

interface UsuariosClientProps {
  initialData: GetUsuariosResult;
  planes: PlanOption[];
  sucursales: SucursalOption[];
  isSuperAdmin?: boolean;
  isEntrenador?: boolean;
}

export function UsuariosClient({
  initialData,
  planes,
  sucursales,
  isSuperAdmin = false,
  isEntrenador = false,
}: UsuariosClientProps) {
  const [data, setData] = useState<GetUsuariosResult>(initialData);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sucursalFilter, setSucursalFilter] = useState("ALL");
  const [page, setPage] = useState(initialData.currentPage);
  const [pageSize] = useState(10);
  const [isPending, startTransition] = useTransition();

  // Modal de Crear / Editar
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UsuarioItem | null>(null);

  // Modal de Exportación Excel
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const hasActiveFilters = Boolean(
    debouncedSearch.trim() ||
      roleFilter !== "ALL" ||
      statusFilter !== "ALL" ||
      sucursalFilter !== "ALL"
  );

  // Debounce para la búsqueda (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1); // Volver a la primera página al buscar
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  // Cargar datos al cambiar filtros o página
  const fetchData = useCallback(() => {
    startTransition(async () => {
      const res = await getUsuarios({
        page,
        pageSize,
        search: debouncedSearch,
        role: roleFilter,
        status: statusFilter,
        sucursalId: sucursalFilter,
      });
      setData(res);
    });
  }, [page, pageSize, debouncedSearch, roleFilter, statusFilter, sucursalFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOpenCreate = () => {
    setSelectedUser(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (usuario: UsuarioItem) => {
    setSelectedUser(usuario);
    setIsModalOpen(true);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  return (
    <div className="space-y-6">
      {/* Barra de Controles: Búsqueda, Filtros y Botón de Acción */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center flex-wrap">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Buscar por nombre, email, DNI o teléfono..."
            className="sm:max-w-xs md:max-w-sm"
          />

          <div className="flex items-center gap-2 flex-wrap">
            <Select
              value={sucursalFilter}
              onChange={(e) => {
                setSucursalFilter(e.target.value);
                setPage(1);
              }}
              className="w-44 text-xs"
            >
              <option value="ALL">Todas las sucursales</option>
              {sucursales.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  📍 {s.barrio}
                </option>
              ))}
              <option value="NONE">Sin sucursal</option>
            </Select>

            <Select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="w-36 text-xs"
            >
              <option value="ALL">Todos los roles</option>
              <option value="USER">Miembros</option>
              <option value="ENTRENADOR">Entrenadores</option>
              {!isEntrenador && <option value="ADMIN">Admins</option>}
              {isSuperAdmin && <option value="SUPERADMIN">Super Admin</option>}
            </Select>

            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-36 text-xs"
            >
              <option value="ALL">Todos los estados</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 transition-colors shadow-xs cursor-pointer"
            title="Elegir campos y descargar listado de usuarios en Excel (.xlsx)"
          >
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
                d="M12 10v6m0 0l-3-3m3 3l3-3M5 20h14a2 2 0 002-2V8.414a1 1 0 00-.293-.707l-4.414-4.414A1 1 0 0015.586 3H5a2 2 0 00-2 2v13a2 2 0 002 2z"
              />
            </svg>
            Excel
          </button>

          <Button
            type="button"
            variant="primary"
            onClick={handleOpenCreate}
            className="shrink-0"
          >
            <svg
              className="h-4 w-4 mr-1.5"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            Nuevo Miembro
          </Button>
        </div>
      </div>

      {/* Tabla de Usuarios */}
      <UsuariosTable
        usuarios={data.usuarios}
        isLoading={isPending}
        onEdit={handleOpenEdit}
        onRefresh={fetchData}
      />

      {/* Paginación */}
      <Pagination
        currentPage={data.currentPage}
        totalPages={data.totalPages}
        totalItems={data.totalItems}
        pageSize={data.pageSize}
        onPageChange={handlePageChange}
      />

      {/* Modal ABM (Crear / Editar) */}
      <UsuarioFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        usuario={selectedUser}
        planes={planes}
        sucursales={sucursales}
        isSuperAdmin={isSuperAdmin}
        isEntrenador={isEntrenador}
        onSuccess={fetchData}
      />

      {/* Modal de Exportación Excel */}
      <ExportarUsuariosModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        isEntrenador={isEntrenador}
        activeFilters={{
          search: debouncedSearch,
          role: roleFilter,
          status: statusFilter,
          sucursalId: sucursalFilter,
        }}
        hasActiveFilters={hasActiveFilters}
      />
    </div>
  );
}

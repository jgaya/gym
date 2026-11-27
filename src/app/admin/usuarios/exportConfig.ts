import { Role } from "@lib/generated/prisma/enums";
import type { XlsxCellValue } from "@/lib/xlsx-export";
import type { UsuarioExportItem } from "./actions";

export type UsuarioExportFieldGroup =
  | "personales"
  | "gimnasio"
  | "objetivos"
  | "salud"
  | "emergencia";

export type UsuarioExportFieldKey =
  | "id"
  | "dni"
  | "nombre"
  | "apellido"
  | "email"
  | "telefono"
  | "direccion"
  | "birthDate"
  | "sucursal"
  | "sucursalDireccion"
  | "plan"
  | "planDias"
  | "planPrecio"
  | "rutina"
  | "rutinaDiasCount"
  | "role"
  | "estado"
  | "createdAt"
  | "objetivos"
  | "objetivoOtro"
  | "autorizadoPorMedico"
  | "tieneLesion"
  | "detalleLesion"
  | "tomaMedicacion"
  | "detalleMedicacion"
  | "tieneRestricciones"
  | "detalleRestricciones"
  | "observacionesSalud"
  | "emergenciaContacto"
  | "emergenciaParentesco"
  | "emergenciaTelefono";

export interface UsuarioExportFieldDef {
  key: UsuarioExportFieldKey;
  label: string;
  group: UsuarioExportFieldGroup;
  defaultSelected?: boolean;
  adminOnly?: boolean;
  getValue: (u: UsuarioExportItem) => XlsxCellValue;
}

export const USUARIO_EXPORT_GROUPS: {
  id: UsuarioExportFieldGroup;
  title: string;
  icon: string;
}[] = [
  { id: "personales", title: "Datos Personales", icon: "👤" },
  { id: "gimnasio", title: "Membresía y Gimnasio", icon: "🏋️" },
  { id: "objetivos", title: "Objetivos", icon: "🎯" },
  { id: "salud", title: "Ficha de Salud", icon: "🩺" },
  { id: "emergencia", title: "Contacto de Emergencia", icon: "🚨" },
];

const OBJETIVO_LABELS: Record<string, string> = {
  bajar_peso: "Bajar de peso",
  aumentar_masa_muscular: "Aumentar masa muscular",
  mejorar_condicion_fisica: "Mejorar condición física",
  rendimiento_deportivo: "Rendimiento deportivo",
  rehabilitacion: "Rehabilitación",
  salud_bienestar: "Salud y bienestar",
  otro: "Otro",
  hipertrofia: "Hipertrofia",
  fuerza: "Fuerza",
  perdida_grasa: "Pérdida de grasa",
  tonificacion: "Tonificación",
  salud: "Salud",
  rendimiento: "Rendimiento",
  resistencia: "Resistencia",
  cardiovascular: "Cardiovascular",
  mantenimiento: "Mantenimiento",
};

const ROLE_LABELS: Record<Role, string> = {
  [Role.USER]: "Miembro",
  [Role.ENTRENADOR]: "Entrenador",
  [Role.ADMIN]: "Admin",
  [Role.SUPERADMIN]: "Super Admin",
};

function formatDateOnly(isoDate: string | null): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function formatIsoDate(isoDateTime: string | null): string {
  if (!isoDateTime) return "";
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-AR");
}

function formatObjetivos(raw: string | null): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return String(raw);
    return parsed
      .map((item) => {
        const key = String(item).trim();
        if (!key) return "";
        if (OBJETIVO_LABELS[key]) return OBJETIVO_LABELS[key];
        const normalized = key.replace(/_/g, " ");
        return normalized.charAt(0).toUpperCase() + normalized.slice(1);
      })
      .filter(Boolean)
      .join(", ");
  } catch {
    return raw;
  }
}

function formatRutina(u: UsuarioExportItem): string {
  if (!u.rutinasDias || u.rutinasDias.length === 0) {
    return "Sin rutina";
  }
  return u.rutinasDias
    .map((rd) => {
      const prefix = rd.nombreDia?.trim()
        ? rd.nombreDia.trim()
        : `Día ${rd.diaNumero}`;
      return `${prefix}: ${rd.rutinaNombre}`;
    })
    .join(" | ");
}

export const USUARIO_EXPORT_FIELDS: UsuarioExportFieldDef[] = [
  // Datos Personales
  {
    key: "id",
    label: "ID",
    group: "personales",
    getValue: (u) => u.id,
  },
  {
    key: "dni",
    label: "DNI",
    group: "personales",
    defaultSelected: true,
    getValue: (u) => u.dni,
  },
  {
    key: "nombre",
    label: "Nombre",
    group: "personales",
    defaultSelected: true,
    getValue: (u) => u.nombre,
  },
  {
    key: "apellido",
    label: "Apellido",
    group: "personales",
    defaultSelected: true,
    getValue: (u) => u.apellido,
  },
  {
    key: "email",
    label: "Email",
    group: "personales",
    defaultSelected: true,
    getValue: (u) => u.email,
  },
  {
    key: "telefono",
    label: "Teléfono",
    group: "personales",
    defaultSelected: true,
    getValue: (u) => u.telefono,
  },
  {
    key: "direccion",
    label: "Dirección",
    group: "personales",
    getValue: (u) => u.direccion ?? "",
  },
  {
    key: "birthDate",
    label: "Fecha de Nacimiento",
    group: "personales",
    getValue: (u) => formatDateOnly(u.birthDate),
  },

  // Membresía y Gimnasio
  {
    key: "sucursal",
    label: "Sucursal",
    group: "gimnasio",
    defaultSelected: true,
    getValue: (u) => u.sucursalBarrio ?? "Sin sucursal",
  },
  {
    key: "sucursalDireccion",
    label: "Dirección de Sucursal",
    group: "gimnasio",
    getValue: (u) => u.sucursalDireccion ?? "",
  },
  {
    key: "plan",
    label: "Plan",
    group: "gimnasio",
    defaultSelected: true,
    getValue: (u) => u.planNombre ?? "Sin plan",
  },
  {
    key: "planDias",
    label: "Días por Semana (Plan)",
    group: "gimnasio",
    getValue: (u) => u.planDiasPorSemana ?? "",
  },
  {
    key: "planPrecio",
    label: "Precio del Plan",
    group: "gimnasio",
    adminOnly: true,
    getValue: (u) => (u.planPrecio != null ? u.planPrecio : ""),
  },
  {
    key: "rutina",
    label: "Rutina Asignada",
    group: "gimnasio",
    defaultSelected: true,
    getValue: (u) => formatRutina(u),
  },
  {
    key: "rutinaDiasCount",
    label: "Cantidad de Días con Rutina",
    group: "gimnasio",
    getValue: (u) => u.rutinasDias.length,
  },
  {
    key: "role",
    label: "Rol",
    group: "gimnasio",
    defaultSelected: true,
    getValue: (u) => ROLE_LABELS[u.role] ?? u.role,
  },
  {
    key: "estado",
    label: "Estado",
    group: "gimnasio",
    defaultSelected: true,
    getValue: (u) => (u.isActive ? "Activo" : "Inactivo"),
  },
  {
    key: "createdAt",
    label: "Fecha de Alta",
    group: "gimnasio",
    getValue: (u) => formatIsoDate(u.createdAt),
  },

  // Objetivos
  {
    key: "objetivos",
    label: "Objetivos",
    group: "objetivos",
    getValue: (u) => formatObjetivos(u.objetivos),
  },
  {
    key: "objetivoOtro",
    label: "Otro Objetivo (Detalle)",
    group: "objetivos",
    getValue: (u) => u.objetivoOtro ?? "",
  },

  // Ficha de Salud
  {
    key: "autorizadoPorMedico",
    label: "Autorizado por Médico",
    group: "salud",
    getValue: (u) => (u.autorizadoPorMedico ? "Sí" : "No"),
  },
  {
    key: "tieneLesion",
    label: "Tiene Lesión",
    group: "salud",
    getValue: (u) => (u.tieneLesion ? "Sí" : "No"),
  },
  {
    key: "detalleLesion",
    label: "Detalle de Lesión",
    group: "salud",
    getValue: (u) => u.detalleLesion ?? "",
  },
  {
    key: "tomaMedicacion",
    label: "Toma Medicación",
    group: "salud",
    getValue: (u) => (u.tomaMedicacion ? "Sí" : "No"),
  },
  {
    key: "detalleMedicacion",
    label: "Detalle de Medicación",
    group: "salud",
    getValue: (u) => u.detalleMedicacion ?? "",
  },
  {
    key: "tieneRestricciones",
    label: "Tiene Restricciones",
    group: "salud",
    getValue: (u) => (u.tieneRestricciones ? "Sí" : "No"),
  },
  {
    key: "detalleRestricciones",
    label: "Detalle de Restricciones",
    group: "salud",
    getValue: (u) => u.detalleRestricciones ?? "",
  },
  {
    key: "observacionesSalud",
    label: "Observaciones de Salud",
    group: "salud",
    getValue: (u) => u.observacionesSalud ?? "",
  },

  // Contacto de Emergencia
  {
    key: "emergenciaContacto",
    label: "Contacto de Emergencia",
    group: "emergencia",
    getValue: (u) => u.emergenciaContacto ?? "",
  },
  {
    key: "emergenciaParentesco",
    label: "Parentesco (Emergencia)",
    group: "emergencia",
    getValue: (u) => u.emergenciaParentesco ?? "",
  },
  {
    key: "emergenciaTelefono",
    label: "Teléfono de Emergencia",
    group: "emergencia",
    getValue: (u) => u.emergenciaTelefono ?? "",
  },
];

export function getAvailableFields(isEntrenador: boolean): UsuarioExportFieldDef[] {
  return USUARIO_EXPORT_FIELDS.filter((f) => !(isEntrenador && f.adminOnly));
}

export function getDefaultSelectedFields(isEntrenador: boolean): UsuarioExportFieldKey[] {
  return getAvailableFields(isEntrenador)
    .filter((f) => f.defaultSelected)
    .map((f) => f.key);
}

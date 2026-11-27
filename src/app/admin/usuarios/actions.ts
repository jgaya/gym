"use server";

import { revalidatePath } from "next/cache";
import { prisma, type Prisma } from "@lib/prisma";
import { Role } from "@lib/generated/prisma/enums";
import { hashPassword } from "@/lib/password";
import { getCurrentUser } from "@/lib/auth";

export interface GetUsuariosParams {
  page?: number;
  pageSize?: number;
  search?: string;
  role?: string;
  status?: string;
  sucursalId?: string;
}

export interface UsuarioItem {
  id: number;
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  dni: string;
  direccion: string | null;
  birthDate: Date | null;
  avatarUrl: string | null;
  role: Role;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  sucursalId: number | null;
  sucursal: {
    id: number;
    barrio: string;
    direccion: string;
  } | null;
  planId: number | null;
  plan: {
    id: number;
    nombre: string;
    diasPorSemana: number;
  } | null;
  rutinasDias?: {
    id: number;
    diaNumero: number;
    nombreDia: string | null;
    rutina: {
      id: number;
      nombre: string;
    };
  }[];
}

export interface GetUsuariosResult {
  usuarios: UsuarioItem[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

function buildUsuariosWhere({
  search = "",
  role = "ALL",
  status = "ALL",
  sucursalId = "ALL",
  isSuperAdmin,
  isEntrenador,
}: {
  search?: string;
  role?: string;
  status?: string;
  sucursalId?: string;
  isSuperAdmin: boolean;
  isEntrenador: boolean;
}): Prisma.UsuarioWhereInput {
  const trimmedSearch = search.trim();
  const where: Prisma.UsuarioWhereInput = {
    deletedAt: null, // Excluir soft-deleted
  };

  // Si es ENTRENADOR, solo ve Miembros (USER) y Entrenadores (ENTRENADOR)
  // Si es ADMIN, oculta SUPERADMIN
  if (isEntrenador) {
    where.role = { in: [Role.USER, Role.ENTRENADOR] };
  } else if (!isSuperAdmin) {
    where.role = { not: Role.SUPERADMIN };
  }

  if (trimmedSearch) {
    where.OR = [
      { nombre: { contains: trimmedSearch } },
      { apellido: { contains: trimmedSearch } },
      { email: { contains: trimmedSearch } },
      { dni: { contains: trimmedSearch } },
      { telefono: { contains: trimmedSearch } },
    ];
  }

  if (
    role !== "ALL" &&
    (role === "USER" ||
      role === "ENTRENADOR" ||
      (role === "ADMIN" && !isEntrenador) ||
      (role === "SUPERADMIN" && isSuperAdmin))
  ) {
    where.role = role as Role;
  }

  if (status === "active") {
    where.isActive = true;
  } else if (status === "inactive") {
    where.isActive = false;
  }

  if (sucursalId !== "ALL") {
    if (sucursalId === "NONE") {
      where.sucursalId = null;
    } else {
      where.sucursalId = Number(sucursalId);
    }
  }

  return where;
}

export async function getUsuarios({
  page = 1,
  pageSize = 10,
  search = "",
  role = "ALL",
  status = "ALL",
  sucursalId = "ALL",
}: GetUsuariosParams = {}): Promise<GetUsuariosResult> {
  try {
    const sessionUser = await getCurrentUser();
    const isSuperAdmin = sessionUser?.role === Role.SUPERADMIN;
    const isEntrenador = sessionUser?.role === Role.ENTRENADOR;

    const currentPage = Math.max(1, page);
    const take = Math.max(1, Math.min(100, pageSize));
    const skip = (currentPage - 1) * take;

    const where = buildUsuariosWhere({
      search,
      role,
      status,
      sucursalId,
      isSuperAdmin,
      isEntrenador,
    });

    const [totalItems, usuarios] = await Promise.all([
      prisma.usuario.count({ where }),
      prisma.usuario.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: "desc" },
        include: {
          sucursal: {
            select: {
              id: true,
              barrio: true,
              direccion: true,
            },
          },
          plan: {
            select: {
              id: true,
              nombre: true,
              diasPorSemana: true,
            },
          },
          rutinasDias: {
            select: {
              id: true,
              diaNumero: true,
              nombreDia: true,
              rutina: {
                select: {
                  id: true,
                  nombre: true,
                },
              },
            },
            orderBy: { diaNumero: "asc" },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(totalItems / take);

    return {
      usuarios,
      totalItems,
      totalPages,
      currentPage,
      pageSize: take,
    };
  } catch (error) {
    console.error("Error al obtener usuarios:", error);
    return {
      usuarios: [],
      totalItems: 0,
      totalPages: 0,
      currentPage: 1,
      pageSize,
    };
  }
}

export async function getPlanesDisponibles() {
  try {
    return await prisma.plan.findMany({
      where: { isActive: true },
      select: {
        id: true,
        nombre: true,
        diasPorSemana: true,
      },
      orderBy: { diasPorSemana: "asc" },
    });
  } catch (error) {
    console.error("Error al obtener planes:", error);
    return [];
  }
}

export async function getSucursalesDisponibles() {
  try {
    return await prisma.sucursal.findMany({
      where: { isActive: true },
      select: {
        id: true,
        barrio: true,
        direccion: true,
      },
      orderBy: { id: "asc" },
    });
  } catch (error) {
    console.error("Error al obtener sucursales:", error);
    return [];
  }
}

export interface UsuarioFormData {
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  dni: string;
  direccion?: string;
  birthDate?: string; // YYYY-MM-DD
  role: Role;
  password?: string;
  sucursalId?: number | null;
  planId?: number | null;
  isActive?: boolean;
}

export async function crearUsuario(data: UsuarioFormData) {
  try {
    const {
      nombre,
      apellido,
      email,
      telefono,
      dni,
      direccion,
      birthDate,
      role,
      password,
      sucursalId,
      planId,
      isActive,
    } = data;

    if (!nombre || !apellido || !email || !telefono || !dni) {
      return { success: false, error: "Todos los campos obligatorios deben completarse" };
    }

    // Comprobar email duplicado
    const existenteEmail = await prisma.usuario.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (existenteEmail && !existenteEmail.deletedAt) {
      return { success: false, error: "Ya existe un usuario con este correo electrónico" };
    }

    // Comprobar DNI duplicado
    const existenteDni = await prisma.usuario.findUnique({
      where: { dni: dni.trim() },
    });
    if (existenteDni && !existenteDni.deletedAt) {
      return { success: false, error: "Ya existe un usuario con este DNI" };
    }

    // Si el usuario es ENTRENADOR, ADMIN o SUPERADMIN, asignamos o generamos contraseña hasheada
    let passwordHash: string | null = null;
    let targetRole = role || Role.USER;

    const sessionUser = await getCurrentUser();
    const isSuperAdmin = sessionUser?.role === Role.SUPERADMIN;
    const isEntrenador = sessionUser?.role === Role.ENTRENADOR;

    // Un ENTRENADOR solo puede dar de alta usuarios con rol USER
    if (isEntrenador) {
      targetRole = Role.USER;
    } else if (targetRole === Role.SUPERADMIN && !isSuperAdmin) {
      // Un ADMIN común no puede crear usuarios SUPERADMIN
      targetRole = Role.ADMIN;
    }

    if (
      targetRole === Role.ENTRENADOR ||
      targetRole === Role.ADMIN ||
      targetRole === Role.SUPERADMIN
    ) {
      passwordHash = hashPassword(password && password.trim() ? password.trim() : "admin123");
    }

    const nuevoUsuario = await prisma.usuario.create({
      data: {
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        email: email.trim().toLowerCase(),
        telefono: telefono.trim(),
        dni: dni.trim(),
        direccion: direccion?.trim() || null,
        birthDate: birthDate ? new Date(birthDate) : null,
        role: targetRole,
        passwordHash,
        sucursalId: sucursalId ? Number(sucursalId) : null,
        planId: planId ? Number(planId) : null,
        isActive: isActive !== undefined ? isActive : true,
      },
    });

    revalidatePath("/admin/usuarios");
    revalidatePath("/admin/economia");
    revalidatePath("/admin/sucursales");
    return { success: true, usuario: nuevoUsuario };
  } catch (error: unknown) {
    console.error("Error al crear usuario:", error);
    const message = error instanceof Error ? error.message : "Error al registrar el usuario";
    return { success: false, error: message };
  }
}

export async function actualizarUsuario(id: number, data: UsuarioFormData) {
  try {
    const {
      nombre,
      apellido,
      email,
      telefono,
      dni,
      direccion,
      birthDate,
      role,
      password,
      sucursalId,
      planId,
      isActive,
    } = data;

    // Verificar existencia
    const usuarioExistente = await prisma.usuario.findUnique({ where: { id } });
    if (!usuarioExistente) {
      return { success: false, error: "Usuario no encontrado" };
    }

    const sessionUser = await getCurrentUser();
    const isSuperAdmin = sessionUser?.role === Role.SUPERADMIN;
    const isEntrenador = sessionUser?.role === Role.ENTRENADOR;

    // Un ADMIN común no puede modificar a un SUPERADMIN, y un ENTRENADOR no puede modificar a un ADMIN/SUPERADMIN
    if (
      (usuarioExistente.role === Role.SUPERADMIN && !isSuperAdmin) ||
      (isEntrenador &&
        (usuarioExistente.role === Role.ADMIN ||
          usuarioExistente.role === Role.SUPERADMIN))
    ) {
      return { success: false, error: "No tienes permisos para modificar este usuario" };
    }

    // Comprobar si el email pertenece a otro usuario
    const existenteEmail = await prisma.usuario.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (existenteEmail && existenteEmail.id !== id && !existenteEmail.deletedAt) {
      return { success: false, error: "El correo electrónico ya está siendo utilizado por otro usuario" };
    }

    // Comprobar si el DNI pertenece a otro usuario
    const existenteDni = await prisma.usuario.findUnique({
      where: { dni: dni.trim() },
    });
    if (existenteDni && existenteDni.id !== id && !existenteDni.deletedAt) {
      return { success: false, error: "El DNI ya está siendo utilizado por otro usuario" };
    }

    let targetRole = role || Role.USER;
    if (isEntrenador) {
      targetRole = usuarioExistente.role;
    } else if (targetRole === Role.SUPERADMIN && !isSuperAdmin) {
      // Un ADMIN común no puede promover a nadie a SUPERADMIN
      targetRole = usuarioExistente.role === Role.SUPERADMIN ? Role.SUPERADMIN : Role.ADMIN;
    }

    const updateData: Prisma.UsuarioUpdateInput = {
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      email: email.trim().toLowerCase(),
      telefono: telefono.trim(),
      dni: dni.trim(),
      direccion: direccion?.trim() || null,
      birthDate: birthDate ? new Date(birthDate) : null,
      role: targetRole,
      sucursal: sucursalId
        ? { connect: { id: Number(sucursalId) } }
        : { disconnect: true },
      plan: planId ? { connect: { id: Number(planId) } } : { disconnect: true },
      isActive: isActive !== undefined ? isActive : usuarioExistente.isActive,
    };

    if (
      targetRole === Role.ENTRENADOR ||
      targetRole === Role.ADMIN ||
      targetRole === Role.SUPERADMIN
    ) {
      if (password && password.trim()) {
        updateData.passwordHash = hashPassword(password.trim());
      } else if (!usuarioExistente.passwordHash) {
        updateData.passwordHash = hashPassword("admin123");
      }
    } else {
      updateData.passwordHash = null;
    }

    const usuarioActualizado = await prisma.usuario.update({
      where: { id },
      data: updateData,
    });

    revalidatePath("/admin/usuarios");
    return { success: true, usuario: usuarioActualizado };
  } catch (error: unknown) {
    console.error("Error al actualizar usuario:", error);
    const message = error instanceof Error ? error.message : "Error al guardar los cambios";
    return { success: false, error: message };
  }
}

export async function toggleEstadoUsuario(id: number) {
  try {
    const usuario = await prisma.usuario.findUnique({ where: { id } });
    if (!usuario) {
      return { success: false, error: "Usuario no encontrado" };
    }

    const sessionUser = await getCurrentUser();
    const isSuperAdmin = sessionUser?.role === Role.SUPERADMIN;
    const isEntrenador = sessionUser?.role === Role.ENTRENADOR;

    if (
      (usuario.role === Role.SUPERADMIN && !isSuperAdmin) ||
      (isEntrenador &&
        (usuario.role === Role.ADMIN || usuario.role === Role.SUPERADMIN))
    ) {
      return { success: false, error: "No tienes permisos para modificar este usuario" };
    }

    const usuarioActualizado = await prisma.usuario.update({
      where: { id },
      data: { isActive: !usuario.isActive },
    });

    revalidatePath("/admin/usuarios");
    return { success: true, isActive: usuarioActualizado.isActive };
  } catch (error: unknown) {
    console.error("Error al cambiar estado de usuario:", error);
    const message = error instanceof Error ? error.message : "Error al modificar estado";
    return { success: false, error: message };
  }
}

export async function eliminarUsuario(id: number) {
  try {
    const usuario = await prisma.usuario.findUnique({ where: { id } });
    if (!usuario) {
      return { success: false, error: "Usuario no encontrado" };
    }

    const sessionUser = await getCurrentUser();
    const isSuperAdmin = sessionUser?.role === Role.SUPERADMIN;
    const isEntrenador = sessionUser?.role === Role.ENTRENADOR;

    if (
      (usuario.role === Role.SUPERADMIN && !isSuperAdmin) ||
      (isEntrenador &&
        (usuario.role === Role.ADMIN || usuario.role === Role.SUPERADMIN))
    ) {
      return { success: false, error: "No tienes permisos para eliminar este usuario" };
    }

    // Soft delete: marcamos deletedAt y desactivamos
    await prisma.usuario.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    });

    revalidatePath("/admin/usuarios");
    return { success: true };
  } catch (error: unknown) {
    console.error("Error al eliminar usuario:", error);
    const message = error instanceof Error ? error.message : "Error al eliminar el usuario";
    return { success: false, error: message };
  }
}

// -----------------------------------------------------------------------------
// ASIGNACIÓN DE RUTINAS Y PLANTILLAS MULTI-DÍA A USUARIOS
// -----------------------------------------------------------------------------

export type AsignacionRutinaData = NonNullable<Awaited<ReturnType<typeof getAsignacionRutinaUsuario>>>;

export async function getAsignacionRutinaUsuario(usuarioId: number) {
  try {
    const usuario = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        id: true,
        nombre: true,
        apellido: true,
        planId: true,
        plan: {
          select: {
            id: true,
            nombre: true,
            diasPorSemana: true,
          },
        },
        rutinasDias: {
          orderBy: { diaNumero: "asc" },
          include: {
            rutina: {
              include: {
                ejercicios: {
                  include: {
                    ejercicio: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!usuario) return null;

    // Obtener plantillas disponibles para el plan del usuario
    const templatesDisponibles = usuario.planId
      ? await prisma.planRutinaTemplate.findMany({
          where: {
            planId: usuario.planId,
            isActive: true,
            deletedAt: null,
          },
          include: {
            dias: {
              orderBy: { diaNumero: "asc" },
              include: {
                rutina: {
                  include: {
                    _count: {
                      select: { ejercicios: true },
                    },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : [];

    // Obtener catálogo de rutinas activas para selección manual por día
    const rutinasCatalogo = await prisma.rutina.findMany({
      where: { isActive: true, deletedAt: null },
      select: {
        id: true,
        nombre: true,
        _count: {
          select: { ejercicios: true },
        },
      },
      orderBy: { nombre: "asc" },
    });

    return {
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        plan: usuario.plan
          ? {
              id: usuario.plan.id,
              nombre: usuario.plan.nombre,
              diasPorSemana: usuario.plan.diasPorSemana,
            }
          : null,
      },
      rutinasDias: usuario.rutinasDias,
      templatesDisponibles: templatesDisponibles.map((t) => ({
        id: t.id,
        nombre: t.nombre,
        descripcion: t.descripcion,
        totalDias: t.dias.length,
        dias: t.dias.map((d) => ({
          diaNumero: d.diaNumero,
          nombreDia: d.nombreDia,
          rutinaId: d.rutinaId,
          rutinaNombre: d.rutina.nombre,
          totalEjercicios: d.rutina._count.ejercicios,
        })),
      })),
      rutinasDisponibles: rutinasCatalogo.map((r) => ({
        id: r.id,
        nombre: r.nombre,
        totalEjercicios: r._count.ejercicios,
      })),
    };
  } catch (error) {
    console.error("Error al obtener asignación de rutina de usuario:", error);
    return null;
  }
}

export interface DiaPersonalizadoInput {
  diaNumero: number;
  nombreDia?: string;
  rutinaId: number;
}

export async function asignarRutinasPersonalizadasAUsuario({
  usuarioId,
  dias,
}: {
  usuarioId: number;
  dias: DiaPersonalizadoInput[];
}) {
  try {
    const usuario = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        id: true,
        planId: true,
        plan: {
          select: {
            diasPorSemana: true,
          },
        },
      },
    });

    if (!usuario) {
      return { success: false, error: "Usuario no encontrado" };
    }

    if (!usuario.plan) {
      return { success: false, error: "El usuario no tiene un plan de membresía asignado" };
    }

    // Filtrar días válidos con rutina seleccionada
    const diasValidos = dias.filter((d) => d.rutinaId && Number(d.rutinaId) > 0);
    if (diasValidos.length === 0) {
      return { success: false, error: "Debes seleccionar al menos una rutina para algún día" };
    }

    if (diasValidos.length > usuario.plan.diasPorSemana) {
      return {
        success: false,
        error: `El plan del socio permite como máximo ${usuario.plan.diasPorSemana} días por semana`,
      };
    }

    // Ejecutar en transacción
    await prisma.$transaction(async (tx) => {
      // 1. Eliminar asignaciones previas de días del usuario
      await tx.usuarioRutinaDia.deleteMany({
        where: { usuarioId },
      });

      // 2. Crear las nuevas asignaciones personalizadas
      for (const d of diasValidos) {
        await tx.usuarioRutinaDia.create({
          data: {
            usuarioId,
            diaNumero: d.diaNumero,
            nombreDia: d.nombreDia?.trim() || `Día ${d.diaNumero}`,
            rutinaId: Number(d.rutinaId),
            isActive: true,
          },
        });
      }

      // 3. Inicializar UsuarioEjercicio para todos los ejercicios de las rutinas asignadas
      const rutinaIds = diasValidos.map((d) => Number(d.rutinaId));
      const ejerciciosRutinas = await tx.rutinaEjercicio.findMany({
        where: { rutinaId: { in: rutinaIds } },
        select: { ejercicioId: true },
      });

      const uniqueEjercicioIds = Array.from(new Set(ejerciciosRutinas.map((e) => e.ejercicioId)));

      for (const ejercicioId of uniqueEjercicioIds) {
        const existe = await tx.usuarioEjercicio.findUnique({
          where: {
            usuarioId_ejercicioId: {
              usuarioId,
              ejercicioId,
            },
          },
        });
        if (!existe) {
          await tx.usuarioEjercicio.create({
            data: {
              usuarioId,
              ejercicioId,
              pesoActual: 0,
            },
          });
        }
      }
    });

    revalidatePath("/admin/usuarios");
    revalidatePath("/mi-rutina");
    return { success: true };
  } catch (error: unknown) {
    console.error("Error al asignar rutinas personalizadas:", error);
    const message = error instanceof Error ? error.message : "Error al guardar la asignación personalizada";
    return { success: false, error: message };
  }
}


export async function asignarTemplateAUsuario({
  usuarioId,
  templateId,
}: {
  usuarioId: number;
  templateId: number;
}) {
  try {
    const usuario = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true, planId: true },
    });
    if (!usuario) {
      return { success: false, error: "Usuario no encontrado" };
    }

    const template = await prisma.planRutinaTemplate.findUnique({
      where: { id: templateId },
      include: {
        dias: {
          include: {
            rutina: {
              include: {
                ejercicios: true,
              },
            },
          },
        },
      },
    });
    if (!template) {
      return { success: false, error: "Plantilla no encontrada" };
    }

    // Ejecutar en transacción
    await prisma.$transaction(async (tx) => {
      // 1. Eliminar asignaciones previas de días del usuario
      await tx.usuarioRutinaDia.deleteMany({
        where: { usuarioId },
      });

      // 2. Crear las nuevas asignaciones según los días de la plantilla
      for (const d of template.dias) {
        await tx.usuarioRutinaDia.create({
          data: {
            usuarioId,
            diaNumero: d.diaNumero,
            nombreDia: d.nombreDia || `Día ${d.diaNumero}`,
            rutinaId: d.rutinaId,
            isActive: true,
          },
        });
      }

      // 3. Inicializar UsuarioEjercicio para todos los ejercicios de las rutinas si no existen
      const allEjercicios = template.dias.flatMap((d) => d.rutina.ejercicios);
      const uniqueEjercicioIds = Array.from(new Set(allEjercicios.map((e) => e.ejercicioId)));

      for (const ejercicioId of uniqueEjercicioIds) {
        const existe = await tx.usuarioEjercicio.findUnique({
          where: {
            usuarioId_ejercicioId: {
              usuarioId,
              ejercicioId,
            },
          },
        });
        if (!existe) {
          await tx.usuarioEjercicio.create({
            data: {
              usuarioId,
              ejercicioId,
              pesoActual: 0,
            },
          });
        }
      }
    });

    revalidatePath("/admin/usuarios");
    revalidatePath("/mi-rutina");
    return { success: true };
  } catch (error: unknown) {
    console.error("Error al asignar plantilla a usuario:", error);
    const message = error instanceof Error ? error.message : "Error al asignar la plantilla";
    return { success: false, error: message };
  }
}

export async function desasignarRutinaUsuario(usuarioId: number) {
  try {
    await prisma.usuarioRutinaDia.deleteMany({
      where: { usuarioId },
    });

    revalidatePath("/admin/usuarios");
    revalidatePath("/mi-rutina");
    return { success: true };
  } catch (error: unknown) {
    console.error("Error al desasignar rutinas de usuario:", error);
    const message = error instanceof Error ? error.message : "Error al desasignar las rutinas";
    return { success: false, error: message };
  }
}

export interface UsuarioExportItem {
  id: number;
  dni: string;
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  direccion: string | null;
  birthDate: string | null; // YYYY-MM-DD (UTC)
  role: Role;
  isActive: boolean;
  createdAt: string; // ISO string
  sucursalBarrio: string | null;
  sucursalDireccion: string | null;
  planNombre: string | null;
  planDiasPorSemana: number | null;
  planPrecio: number | null;
  rutinasDias: {
    diaNumero: number;
    nombreDia: string | null;
    rutinaNombre: string;
  }[];
  objetivos: string | null;
  objetivoOtro: string | null;
  autorizadoPorMedico: boolean;
  tieneLesion: boolean;
  detalleLesion: string | null;
  tomaMedicacion: boolean;
  detalleMedicacion: string | null;
  tieneRestricciones: boolean;
  detalleRestricciones: string | null;
  observacionesSalud: string | null;
  emergenciaContacto: string | null;
  emergenciaParentesco: string | null;
  emergenciaTelefono: string | null;
}

/**
 * Obtiene todos los usuarios visibles para el rol actual listos para exportar a Excel.
 */
export async function getUsuariosParaExportar(
  filters?: Omit<GetUsuariosParams, "page" | "pageSize">
): Promise<{ success: boolean; usuarios?: UsuarioExportItem[]; error?: string }> {
  try {
    const sessionUser = await getCurrentUser();
    if (
      !sessionUser ||
      (sessionUser.role !== Role.ADMIN &&
        sessionUser.role !== Role.SUPERADMIN &&
        sessionUser.role !== Role.ENTRENADOR)
    ) {
      return { success: false, error: "No autorizado para exportar usuarios." };
    }

    const isSuperAdmin = sessionUser.role === Role.SUPERADMIN;
    const isEntrenador = sessionUser.role === Role.ENTRENADOR;

    const where = buildUsuariosWhere({
      search: filters?.search,
      role: filters?.role,
      status: filters?.status,
      sucursalId: filters?.sucursalId,
      isSuperAdmin,
      isEntrenador,
    });

    const usuariosRaw = await prisma.usuario.findMany({
      where,
      orderBy: [{ apellido: "asc" }, { nombre: "asc" }],
      include: {
        sucursal: {
          select: {
            barrio: true,
            direccion: true,
          },
        },
        plan: {
          select: {
            nombre: true,
            diasPorSemana: true,
            precio: true,
          },
        },
        rutinasDias: {
          select: {
            diaNumero: true,
            nombreDia: true,
            rutina: {
              select: {
                nombre: true,
              },
            },
          },
          orderBy: { diaNumero: "asc" },
        },
      },
    });

    const usuarios: UsuarioExportItem[] = usuariosRaw.map((u) => ({
      id: u.id,
      dni: u.dni,
      nombre: u.nombre,
      apellido: u.apellido,
      email: u.email,
      telefono: u.telefono,
      direccion: u.direccion,
      birthDate: u.birthDate ? u.birthDate.toISOString().split("T")[0] : null,
      role: u.role,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      sucursalBarrio: u.sucursal?.barrio ?? null,
      sucursalDireccion: u.sucursal?.direccion ?? null,
      planNombre: u.plan?.nombre ?? null,
      planDiasPorSemana: u.plan?.diasPorSemana ?? null,
      planPrecio: isEntrenador
        ? null
        : u.plan?.precio != null
          ? Number(u.plan.precio)
          : null,
      rutinasDias: u.rutinasDias.map((rd) => ({
        diaNumero: rd.diaNumero,
        nombreDia: rd.nombreDia,
        rutinaNombre: rd.rutina.nombre,
      })),
      objetivos: u.objetivos,
      objetivoOtro: u.objetivoOtro,
      autorizadoPorMedico: u.autorizadoPorMedico,
      tieneLesion: u.tieneLesion,
      detalleLesion: u.detalleLesion,
      tomaMedicacion: u.tomaMedicacion,
      detalleMedicacion: u.detalleMedicacion,
      tieneRestricciones: u.tieneRestricciones,
      detalleRestricciones: u.detalleRestricciones,
      observacionesSalud: u.observacionesSalud,
      emergenciaContacto: u.emergenciaContacto,
      emergenciaParentesco: u.emergenciaParentesco,
      emergenciaTelefono: u.emergenciaTelefono,
    }));

    return { success: true, usuarios };
  } catch (error) {
    console.error("Error al obtener usuarios para exportar:", error);
    return {
      success: false,
      error: "Ocurrió un error al preparar los datos de usuarios.",
    };
  }
}

export interface RutinaImprimibleEjercicio {
  ejercicioId: number;
  nombre: string;
  grupoMuscular: string | null;
  grupoNumero: number | null;
  orden: number;
  series: number;
  repeticiones: string;
  kilajeKg: number | null;
  descansoSegundos: number | null;
  notas: string | null;
}

export interface RutinaImprimibleDia {
  diaNumero: number;
  nombreDia: string;
  rutinaNombre: string;
  ejercicios: RutinaImprimibleEjercicio[];
}

export interface RutinaImprimibleData {
  usuario: {
    id: number;
    nombre: string;
    apellido: string;
    dni: string;
    birthDate: string | null; // YYYY-MM-DD
    objetivos: string | null;
    objetivoOtro: string | null;
  };
  planNombre: string | null;
  planDiasPorSemana: number | null;
  entrenadorNombre: string;
  instagramHandle: string;
  dias: RutinaImprimibleDia[];
}

function extractInstagramHandle(url: string | null | undefined): string {
  if (!url) return "@merakientrenamiento";
  const trimmed = url.trim();
  if (!trimmed) return "@merakientrenamiento";
  if (trimmed.startsWith("@")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const segment = parsed.pathname.split("/").filter(Boolean)[0];
    if (segment) return `@${segment.replace(/^@/, "")}`;
  } catch {
    // Fallback si la URL no tiene protocolo
    const match = trimmed.match(/instagram\.com\/([^/?#]+)/i);
    if (match?.[1]) return `@${match[1]}`;
  }
  return "@merakientrenamiento";
}

/**
 * Obtiene la rutina completa asignada a un usuario (con pesos y notas personalizadas)
 * lista para generar la ficha imprimible en PDF apaisado.
 */
export async function getUsuarioRutinaParaImprimir(
  usuarioId: number
): Promise<{ success: boolean; data?: RutinaImprimibleData; error?: string }> {
  try {
    const sessionUser = await getCurrentUser();
    if (
      !sessionUser ||
      (sessionUser.role !== Role.ADMIN &&
        sessionUser.role !== Role.SUPERADMIN &&
        sessionUser.role !== Role.ENTRENADOR)
    ) {
      return { success: false, error: "No autorizado para imprimir rutinas." };
    }

    const usuario = await prisma.usuario.findFirst({
      where: { id: usuarioId, deletedAt: null },
      select: {
        id: true,
        nombre: true,
        apellido: true,
        dni: true,
        birthDate: true,
        role: true,
        objetivos: true,
        objetivoOtro: true,
        sucursal: {
          select: {
            barrio: true,
            urlInstagram: true,
          },
        },
        plan: {
          select: {
            nombre: true,
            diasPorSemana: true,
          },
        },
        rutinasDias: {
          where: { isActive: true },
          orderBy: { diaNumero: "asc" },
          include: {
            rutina: {
              include: {
                ejercicios: {
                  orderBy: { orden: "asc" },
                  include: {
                    ejercicio: {
                      select: {
                        id: true,
                        nombre: true,
                        grupoMuscular: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        ejerciciosPersonalizados: {
          select: {
            ejercicioId: true,
            pesoActual: true,
            series: true,
            repeticiones: true,
            notas: true,
          },
        },
      },
    });

    if (!usuario) {
      return { success: false, error: "Usuario no encontrado." };
    }

    // Validación RBAC coherente con el listado de usuarios
    if (
      sessionUser.role === Role.ENTRENADOR &&
      (usuario.role === Role.ADMIN || usuario.role === Role.SUPERADMIN)
    ) {
      return { success: false, error: "No autorizado para acceder a este usuario." };
    }
    if (sessionUser.role === Role.ADMIN && usuario.role === Role.SUPERADMIN) {
      return { success: false, error: "No autorizado para acceder a este usuario." };
    }

    const personalizadoMap = new Map(
      usuario.ejerciciosPersonalizados.map((ep) => [ep.ejercicioId, ep])
    );

    const dias: RutinaImprimibleDia[] = usuario.rutinasDias
      .filter((rd) => rd.rutina && !rd.rutina.deletedAt)
      .map((rd) => ({
        diaNumero: rd.diaNumero,
        nombreDia: rd.nombreDia?.trim() || `Día ${rd.diaNumero}`,
        rutinaNombre: rd.rutina.nombre,
        ejercicios: rd.rutina.ejercicios.map((re) => {
          const pers = personalizadoMap.get(re.ejercicioId);
          const pesoPers = pers?.pesoActual ?? 0;
          const pesoSug = re.pesoSugerido ?? 0;
          const kilajeKg =
            pesoPers > 0 ? pesoPers : pesoSug > 0 ? pesoSug : null;

          return {
            ejercicioId: re.ejercicioId,
            nombre: re.ejercicio.nombre,
            grupoMuscular: re.ejercicio.grupoMuscular,
            grupoNumero: re.grupoNumero,
            orden: re.orden,
            series: pers?.series ?? re.series,
            repeticiones: pers?.repeticiones?.trim() || re.repeticiones,
            kilajeKg,
            descansoSegundos: re.descansoSegundos,
            notas: pers?.notas?.trim() || re.notas?.trim() || null,
          };
        }),
      }));

    const entrenadorNombre =
      sessionUser.role === Role.ENTRENADOR
        ? `${sessionUser.nombre} ${sessionUser.apellido}`.trim()
        : "";

    return {
      success: true,
      data: {
        usuario: {
          id: usuario.id,
          nombre: usuario.nombre,
          apellido: usuario.apellido,
          dni: usuario.dni,
          birthDate: usuario.birthDate
            ? usuario.birthDate.toISOString().split("T")[0]
            : null,
          objetivos: usuario.objetivos,
          objetivoOtro: usuario.objetivoOtro,
        },
        planNombre: usuario.plan?.nombre ?? null,
        planDiasPorSemana: usuario.plan?.diasPorSemana ?? null,
        entrenadorNombre,
        instagramHandle: extractInstagramHandle(usuario.sucursal?.urlInstagram),
        dias,
      },
    };
  } catch (error) {
    console.error("Error al obtener rutina para imprimir:", error);
    return {
      success: false,
      error: "Ocurrió un error al preparar la rutina para imprimir.",
    };
  }
}


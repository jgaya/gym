/**
 * Generador de ficha de rutina imprimible (PDF vía impresión A4 apaisada)
 * replicando la estética institucional de MERAKI — Centro de Entrenamiento.
 */

import type {
  RutinaImprimibleData,
  RutinaImprimibleDia,
  RutinaImprimibleEjercicio,
} from "./actions";

const ROWS_PER_TABLE = 20;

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

type SheetRow =
  | { kind: "day"; title: string }
  | {
      kind: "exercise";
      numLabel: string;
      nombre: string;
      series: string;
      repeticiones: string;
      kilaje: string;
      descanso: string;
      notas: string;
      grupoNumero?: number | null;
      isGroupEnd?: boolean;
    }
  | { kind: "empty"; numLabel: string };

interface SheetPage {
  left: SheetRow[];
  right: SheetRow[];
}

export function escapeHtml(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBirthDateParts(birthDate: string | null): {
  day: string;
  month: string;
  year: string;
} {
  if (!birthDate) return { day: "", month: "", year: "" };
  const [y, m, d] = birthDate.split("-");
  if (!y || !m || !d) return { day: "", month: "", year: "" };
  return { day: d, month: m, year: y };
}

function formatCurrentDateParts(): {
  day: string;
  month: string;
  year: string;
} {
  const now = new Date();
  return {
    day: String(now.getDate()).padStart(2, "0"),
    month: String(now.getMonth() + 1).padStart(2, "0"),
    year: String(now.getFullYear()),
  };
}

function formatObjetivosLine(
  raw: string | null,
  otro: string | null
): string {
  const items: string[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const val of parsed) {
          const key = String(val).trim();
          if (!key || key === "otro") continue;
          if (OBJETIVO_LABELS[key]) {
            items.push(OBJETIVO_LABELS[key]);
          } else {
            const clean = key.replace(/_/g, " ");
            items.push(clean.charAt(0).toUpperCase() + clean.slice(1));
          }
        }
      }
    } catch {
      if (raw.trim()) items.push(raw.trim());
    }
  }
  if (otro?.trim()) {
    items.push(otro.trim());
  }
  return items.join(", ");
}

function formatKilaje(kg: number | null): string {
  if (kg === null || kg <= 0) return "";
  return Number.isInteger(kg) ? String(kg) : String(kg).replace(".", ",");
}

/**
 * Agrupa de forma consecutiva los ejercicios que comparten el mismo `grupoNumero`
 * (ubicando el bloque completo en la posición de la primera aparición del grupo,
 * replicando la lógica de MiRutinaClient).
 */
function groupExercisesForDay(
  ejercicios: RutinaImprimibleEjercicio[]
): RutinaImprimibleEjercicio[] {
  const blocks: RutinaImprimibleEjercicio[][] = [];
  const groupMap = new Map<number, RutinaImprimibleEjercicio[]>();

  for (const ej of ejercicios) {
    if (ej.grupoNumero && ej.grupoNumero >= 1 && ej.grupoNumero <= 10) {
      let groupList = groupMap.get(ej.grupoNumero);
      if (!groupList) {
        groupList = [];
        groupMap.set(ej.grupoNumero, groupList);
        blocks.push(groupList);
      }
      groupList.push(ej);
    } else {
      blocks.push([ej]);
    }
  }

  return blocks.flat();
}

function buildDayBlock(dia: RutinaImprimibleDia): SheetRow[] {
  const dayLabel = dia.nombreDia.toLowerCase().includes("día")
    ? dia.nombreDia
    : `Día ${dia.diaNumero} — ${dia.nombreDia}`;
  const fullTitle =
    dia.rutinaNombre &&
    !dayLabel.toLowerCase().includes(dia.rutinaNombre.toLowerCase())
      ? `${dayLabel} (${dia.rutinaNombre})`
      : dayLabel;

  const rows: SheetRow[] = [{ kind: "day", title: fullTitle }];
  const groupedExercises = groupExercisesForDay(dia.ejercicios);

  groupedExercises.forEach((ej, index) => {
    const validGroup =
      ej.grupoNumero && ej.grupoNumero >= 1 && ej.grupoNumero <= 10
        ? ej.grupoNumero
        : null;
    const nextEj = groupedExercises[index + 1];
    const nextGroup =
      nextEj?.grupoNumero && nextEj.grupoNumero >= 1 && nextEj.grupoNumero <= 10
        ? nextEj.grupoNumero
        : null;
    const isGroupEnd = Boolean(validGroup && nextGroup !== validGroup);

    const numLabel = validGroup ? `${index + 1} G${validGroup}` : `${index + 1}`;

    rows.push({
      kind: "exercise",
      numLabel,
      nombre: ej.nombre,
      series: String(ej.series),
      repeticiones: ej.repeticiones,
      kilaje: formatKilaje(ej.kilajeKg),
      descanso: ej.descansoSegundos != null ? `${ej.descansoSegundos}"` : "",
      notas: "",
      grupoNumero: validGroup,
      isGroupEnd,
    });
  });

  return rows;
}

function padRows(
  rows: SheetRow[],
  targetLength: number,
  numberBlankRows: boolean
): SheetRow[] {
  const out = rows.slice(0, targetLength);
  for (let i = out.length; i < targetLength; i++) {
    out.push({
      kind: "empty",
      numLabel: numberBlankRows ? `${i + 1}.` : "",
    });
  }
  return out;
}

function chunkOverflowRows(rows: SheetRow[], limit: number): SheetRow[][] {
  if (rows.length <= limit) return [rows];
  const chunks: SheetRow[][] = [];
  for (let i = 0; i < rows.length; i += limit) {
    chunks.push(rows.slice(i, i + limit));
  }
  return chunks;
}

/**
 * Reparte los días de rutina en páginas de 2 tablas de 20 filas (izq. + der.),
 * evitando cortar un día por la mitad cuando cabe completo en una tabla.
 */
function distributeDaysToPages(
  dias: RutinaImprimibleDia[],
  rowsPerTable = ROWS_PER_TABLE
): SheetPage[] {
  // Caso 0: Sin días asignados -> hoja en blanco idéntica a la planilla física (1..20 en ambas tablas)
  if (dias.length === 0) {
    return [
      {
        left: padRows([], rowsPerTable, true),
        right: padRows([], rowsPerTable, true),
      },
    ];
  }

  const blocks = dias.map(buildDayBlock);

  // Caso 1: Un único día -> izquierda con el día, derecha numerada 1..20 para anotaciones (o continuación si supera 20)
  if (blocks.length === 1) {
    const onlyBlock = blocks[0];
    if (onlyBlock.length <= rowsPerTable) {
      return [
        {
          left: padRows(onlyBlock, rowsPerTable, false),
          right: padRows([], rowsPerTable, true),
        },
      ];
    }
    const chunks = chunkOverflowRows(onlyBlock, rowsPerTable);
    const pages: SheetPage[] = [];
    for (let i = 0; i < chunks.length; i += 2) {
      pages.push({
        left: padRows(chunks[i] ?? [], rowsPerTable, false),
        right: padRows(chunks[i + 1] ?? [], rowsPerTable, i + 1 >= chunks.length),
      });
    }
    return pages;
  }

  // Caso 2+: Distribuir bloques en columnas secuenciales de 20 filas respetando balance visual en la 1ª página
  const totalRows = blocks.reduce((acc, b) => acc + b.length, 0);

  // Si todos los días caben cómodamente en una sola hoja (izq <= 20 y der <= 20), buscar partición más equilibrada
  if (totalRows <= rowsPerTable * 2) {
    let bestSplit = -1;
    let bestDiff = Infinity;

    for (let splitIdx = 1; splitIdx < blocks.length; splitIdx++) {
      const leftCount = blocks
        .slice(0, splitIdx)
        .reduce((sum, b) => sum + b.length, 0);
      const rightCount = totalRows - leftCount;

      if (leftCount <= rowsPerTable && rightCount <= rowsPerTable) {
        const diff = Math.abs(leftCount - rightCount);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestSplit = splitIdx;
        }
      }
    }

    if (bestSplit !== -1) {
      const leftRows = blocks.slice(0, bestSplit).flat();
      const rightRows = blocks.slice(bestSplit).flat();
      return [
        {
          left: padRows(leftRows, rowsPerTable, false),
          right: padRows(rightRows, rowsPerTable, false),
        },
      ];
    }
  }

  // Empaquetado secuencial en columnas de 20 filas para rutinas muy extensas (5-7 días o muchos ejercicios)
  const columns: SheetRow[][] = [];
  let currentCol: SheetRow[] = [];

  for (const block of blocks) {
    if (block.length > rowsPerTable) {
      if (currentCol.length > 0) {
        columns.push(currentCol);
        currentCol = [];
      }
      const chunks = chunkOverflowRows(block, rowsPerTable);
      for (let i = 0; i < chunks.length - 1; i++) {
        columns.push(chunks[i]);
      }
      currentCol = chunks[chunks.length - 1];
      continue;
    }

    if (currentCol.length + block.length > rowsPerTable) {
      columns.push(currentCol);
      currentCol = [...block];
    } else {
      currentCol.push(...block);
    }
  }

  if (currentCol.length > 0) {
    columns.push(currentCol);
  }

  const pages: SheetPage[] = [];
  for (let i = 0; i < columns.length; i += 2) {
    const leftCol = columns[i] ?? [];
    const rightCol = columns[i + 1];
    pages.push({
      left: padRows(leftCol, rowsPerTable, false),
      right: padRows(rightCol ?? [], rowsPerTable, !rightCol),
    });
  }

  return pages;
}

function renderDateFieldHtml(parts: {
  day: string;
  month: string;
  year: string;
}): string {
  return `
    <span class="date-slots">
      <span class="date-slot">${escapeHtml(parts.day)}</span>
      <span class="date-sep">/</span>
      <span class="date-slot">${escapeHtml(parts.month)}</span>
      <span class="date-sep">/</span>
      <span class="date-slot date-slot-year">${escapeHtml(parts.year)}</span>
    </span>
  `;
}

function renderTableHtml(rows: SheetRow[]): string {
  const rowsHtml = rows
    .map((row) => {
      if (row.kind === "day") {
        return `
          <tr class="day-row">
            <td colspan="7">${escapeHtml(row.title)}</td>
          </tr>
        `;
      }
      if (row.kind === "empty") {
        return `
          <tr class="empty-row">
            <td class="col-num">${escapeHtml(row.numLabel)}</td>
            <td class="col-ej"></td>
            <td class="col-ser"></td>
            <td class="col-rep"></td>
            <td class="col-kg"></td>
            <td class="col-rest"></td>
            <td class="col-notes"></td>
          </tr>
        `;
      }
      const rowClasses = [
        row.grupoNumero ? "in-group" : "",
        row.isGroupEnd ? "group-end" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `
        <tr${rowClasses ? ` class="${rowClasses}"` : ""}>
          <td class="col-num">${escapeHtml(row.numLabel)}</td>
          <td class="col-ej" title="${escapeHtml(row.nombre)}">${escapeHtml(row.nombre)}</td>
          <td class="col-ser">${escapeHtml(row.series)}</td>
          <td class="col-rep">${escapeHtml(row.repeticiones)}</td>
          <td class="col-kg">${escapeHtml(row.kilaje)}</td>
          <td class="col-rest">${escapeHtml(row.descanso)}</td>
          <td class="col-notes" title="${escapeHtml(row.notas)}">${escapeHtml(row.notas)}</td>
        </tr>
      `;
    })
    .join("");

  return `
    <div class="table-card">
      <table class="routine-table">
        <colgroup>
          <col style="width: 8%;" />
          <col style="width: 30.5%;" />
          <col style="width: 8.5%;" />
          <col style="width: 13%;" />
          <col style="width: 11%;" />
          <col style="width: 11.5%;" />
          <col style="width: 17.5%;" />
        </colgroup>
        <thead>
          <tr>
            <th>N°</th>
            <th>EJERCICIO</th>
            <th>SERIES</th>
            <th>REPETICIONES</th>
            <th>KILAJE (KG)</th>
            <th>DESCANSO<br/>(SEG)</th>
            <th>PROGRESIÓN /<br/>COMENTARIOS</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;
}

export function buildRutinaPrintHtml(data: RutinaImprimibleData): string {
  const fullName = `${data.usuario.nombre} ${data.usuario.apellido}`.trim();
  const birthParts = formatBirthDateParts(data.usuario.birthDate);
  const todayParts = formatCurrentDateParts();
  const emptyDate = { day: "", month: "", year: "" };

  const objetivoText = formatObjetivosLine(
    data.usuario.objetivos,
    data.usuario.objetivoOtro
  );

  const diaRutinaSummary = data.planNombre
    ? data.dias.length > 0
      ? `${data.planNombre} (${data.dias.length} días)`
      : data.planNombre
    : data.dias.length > 0
      ? data.dias.map((d) => d.nombreDia).join(" / ")
      : "";

  const pages = distributeDaysToPages(data.dias, ROWS_PER_TABLE);

  const pagesHtml = pages
    .map(
      (page, idx) => `
    <section class="sheet ${idx > 0 ? "page-break" : ""}">
      <!-- CABECERA ENMARCADA MERAKI -->
      <header class="header-box">
        <div class="brand-block">
          <div class="monogram">M</div>
          <div class="brand-divider"></div>
          <div class="brand-title-wrap">
            <div class="brand-name">MERAKI</div>
            <div class="brand-sub">CENTRO DE ENTRENAMIENTO</div>
          </div>
        </div>

        <div class="meta-grid">
          <div class="meta-col">
            <div class="meta-row">
              <span class="meta-label">NOMBRE:</span>
              <span class="meta-line">${escapeHtml(fullName)}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">ENTRENADOR:</span>
              <span class="meta-line">${escapeHtml(data.entrenadorNombre)}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">FECHA DE NAC.:</span>
              ${renderDateFieldHtml(birthParts)}
            </div>
          </div>

          <div class="meta-col">
            <div class="meta-row">
              <span class="meta-label">FECHA:</span>
              ${renderDateFieldHtml(todayParts)}
            </div>
            <div class="meta-row">
              <span class="meta-label">OBJETIVO:</span>
              <span class="meta-line">${escapeHtml(objetivoText)}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">DÍA / RUTINA:</span>
              <span class="meta-line">${escapeHtml(diaRutinaSummary)}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">FECHA PRÓX. EVALUACIÓN:</span>
              ${renderDateFieldHtml(emptyDate)}
            </div>
          </div>
        </div>
      </header>

      <!-- DOS TABLAS PARALELAS DE 20 FILAS -->
      <main class="tables-grid">
        ${renderTableHtml(page.left)}
        ${renderTableHtml(page.right)}
      </main>

      <!-- BARRA INFERIOR NEGRA MERAKI -->
      <footer class="footer-bar">
        <div class="footer-ig">
          <svg class="ig-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
          </svg>
          <span>${escapeHtml(data.instagramHandle)}</span>
        </div>
        <div class="footer-sep"></div>
        <div class="footer-motto">DISCIPLINA HOY, LIBERTAD MAÑANA.</div>
        <div class="footer-sep"></div>
        <div class="footer-monogram">M</div>
      </footer>
    </section>
  `
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Ficha de Rutina — ${escapeHtml(fullName)} — Gym Meraki</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 7mm 8mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #e5e7eb;
      color: #18181b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    /* Barra superior solo visible en pantalla */
    .no-print {
      position: sticky;
      top: 0;
      z-index: 50;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 20px;
      background: #18181b;
      color: #ffffff;
      border-bottom: 2px solid #16a34a;
      font-size: 13px;
    }

    .no-print-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .btn-print {
      border: none;
      border-radius: 6px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .btn-print-primary {
      background: #16a34a;
      color: #ffffff;
    }

    .btn-print-secondary {
      background: #27272a;
      color: #e4e4e7;
    }

    .sheet {
      width: 281mm;
      margin: 12px auto;
      padding: 4mm 5mm;
      background: #ffffff;
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.14);
      display: flex;
      flex-direction: column;
      gap: 3mm;
    }

    .page-break {
      break-before: page;
      page-break-before: always;
    }

    /* CABECERA */
    .header-box {
      border: 1.2px solid #27272a;
      border-radius: 7px;
      padding: 2.5mm 4mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 5mm;
    }

    .brand-block {
      display: flex;
      align-items: center;
      gap: 3.5mm;
      flex-shrink: 0;
      padding-right: 2mm;
    }

    .monogram {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 32pt;
      font-weight: 400;
      line-height: 0.9;
      color: #18181b;
      letter-spacing: -1px;
    }

    .brand-divider {
      width: 1px;
      height: 11mm;
      background: #3f3f46;
    }

    .brand-title-wrap {
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .brand-name {
      font-size: 18pt;
      font-weight: 700;
      letter-spacing: 3.5px;
      line-height: 1.05;
      color: #18181b;
    }

    .brand-sub {
      font-size: 6.3pt;
      font-weight: 600;
      letter-spacing: 1.3px;
      color: #3f3f46;
      margin-top: 1px;
    }

    .meta-grid {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 1.12fr;
      gap: 2mm 6mm;
    }

    .meta-col {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 1.5mm;
    }

    .meta-row {
      display: flex;
      align-items: flex-end;
      gap: 2mm;
      min-height: 4mm;
    }

    .meta-label {
      font-size: 6.4pt;
      font-weight: 700;
      color: #27272a;
      letter-spacing: 0.3px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .meta-line {
      flex: 1;
      border-bottom: 0.8px solid #52525b;
      font-size: 8pt;
      font-weight: 600;
      color: #09090b;
      padding: 0 2px 0.5px 2px;
      line-height: 1.15;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-height: 3.6mm;
    }

    .date-slots {
      display: inline-flex;
      align-items: flex-end;
      gap: 1.5mm;
      flex: 1;
    }

    .date-slot {
      flex: 1;
      max-width: 11mm;
      border-bottom: 0.8px solid #52525b;
      text-align: center;
      font-size: 8pt;
      font-weight: 600;
      color: #09090b;
      line-height: 1.15;
      min-height: 3.6mm;
    }

    .date-slot-year {
      max-width: 14mm;
    }

    .date-sep {
      font-size: 7.5pt;
      font-weight: 600;
      color: #52525b;
      line-height: 1;
    }

    /* DOS TABLAS PARALELAS */
    .tables-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3mm;
      align-items: stretch;
    }

    .table-card {
      border: 1px solid #27272a;
      border-radius: 6px;
      overflow: hidden;
    }

    .routine-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }

    .routine-table thead tr {
      background: #18181b;
      color: #ffffff;
    }

    .routine-table th {
      padding: 1.6mm 1mm;
      font-size: 5.8pt;
      font-weight: 700;
      text-align: center;
      letter-spacing: 0.25px;
      line-height: 1.1;
      border-right: 0.6px solid #3f3f46;
      vertical-align: middle;
    }

    .routine-table th:last-child {
      border-right: none;
    }

    .routine-table tbody tr {
      height: 6.75mm;
    }

    .routine-table tbody td {
      border-top: 0.6px solid #71717a;
      border-right: 0.6px solid #a1a1aa;
      padding: 0 1.4mm;
      font-size: 7.1pt;
      color: #09090b;
      vertical-align: middle;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .routine-table tbody td:last-child {
      border-right: none;
    }

    .routine-table tbody tr.day-row td {
      background: #e4e4e7;
      font-size: 6.8pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #18181b;
      border-right: none;
      padding: 0 2mm;
    }

    .routine-table tbody tr.in-group td {
      background: #f4f4f5;
    }

    .routine-table tbody tr.in-group td.col-num {
      box-shadow: inset 2.5px 0 0 #18181b;
    }

    .routine-table tbody tr.group-end td {
      border-bottom: 1px solid #3f3f46;
    }

    .col-num {
      text-align: center;
      font-weight: 700;
      font-size: 6.3pt !important;
      color: #27272a !important;
      padding: 0 0.6mm !important;
      overflow: visible !important;
      text-overflow: clip !important;
    }

    .col-ej {
      font-weight: 600;
      text-align: left;
    }

    .col-ser,
    .col-rep,
    .col-kg,
    .col-rest {
      text-align: center;
      font-weight: 600;
    }

    .col-notes {
      text-align: left;
      font-size: 6.4pt !important;
      color: #3f3f46 !important;
    }

    /* FOOTER NEGRO MERAKI */
    .footer-bar {
      background: #18181b;
      color: #ffffff;
      border-radius: 6px;
      padding: 2mm 4.5mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4mm;
      min-height: 10mm;
    }

    .footer-ig {
      display: flex;
      align-items: center;
      gap: 2mm;
      font-size: 7.8pt;
      font-weight: 500;
      letter-spacing: 0.3px;
      white-space: nowrap;
    }

    .ig-icon {
      width: 3.8mm;
      height: 3.8mm;
      flex-shrink: 0;
    }

    .footer-sep {
      width: 1px;
      height: 5.5mm;
      background: #71717a;
      flex-shrink: 0;
    }

    .footer-motto {
      flex: 1;
      text-align: center;
      font-size: 8.2pt;
      font-weight: 600;
      letter-spacing: 3px;
      color: #f4f4f5;
      white-space: nowrap;
    }

    .footer-monogram {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 15pt;
      line-height: 1;
      color: #ffffff;
      padding: 0 1mm;
    }

    @media print {
      html, body {
        background: #ffffff;
      }
      .no-print {
        display: none !important;
      }
      .sheet {
        width: 100%;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <div>
      <strong>MERAKI — Ficha de Rutina (A4 Apaisada)</strong>
      <span style="color: #a1a1aa; margin-left: 8px;">${escapeHtml(fullName)} • DNI ${escapeHtml(data.usuario.dni)}</span>
    </div>
    <div class="no-print-actions">
      <button type="button" class="btn-print btn-print-primary" onclick="window.print()">Imprimir / Guardar PDF</button>
      <button type="button" class="btn-print btn-print-secondary" onclick="window.close()">Cerrar</button>
    </div>
  </div>

  ${pagesHtml}

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 350);
    };
  </script>
</body>
</html>`;
}

/**
 * Escribe la ficha imprimible en una ventana ya abierta (o abre una nueva) y dispara impresión / PDF.
 */
export function imprimirRutinaPDF(
  data: RutinaImprimibleData,
  targetWindow?: Window | null
): boolean {
  const printWindow =
    targetWindow ?? window.open("", "_blank", "width=1200,height=840");

  if (!printWindow) {
    return false;
  }

  const html = buildRutinaPrintHtml(data);
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}

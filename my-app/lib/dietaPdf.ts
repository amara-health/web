import type { UserOptions } from "jspdf-autotable";
import { DIAS_DIETA, MEDIDAS_TXT, lineaItem, type ComidaDieta } from "@/lib/dieta";
import type { MetricaPdf } from "@/lib/medidas";

// Descarga las librerías del PDF en segundo plano (al abrir la pantalla) para que el clic en "Descargar PDF" no espere.
export function precargarPdf() {
  void Promise.all([import("jspdf"), import("jspdf-autotable")]).catch(() => {});
}

// Genera y descarga el PDF de la dieta en el navegador (hoja horizontal, un cuadro por tiempo de comida).
// Las librerías se cargan solo al descargar, para no hacer más pesada la página.
export async function descargarDietaPdf(dias: Record<string, ComidaDieta[]>, info: {
  cliente: string;
  fecha: string;
  recomendaciones?: string[];
  meta?: { kcal: number; macros: { p: number; c: number; g: number } };
  // Progreso: cambio entre las medidas de inicio y las más recientes. seguimiento=false: aún solo hay medidas de inicio.
  progreso?: { metricas: MetricaPdf[]; seguimiento: boolean };
  // Datos del nutriólogo: nombre completo, escuela, carrera y cédula profesional (los tres últimos pueden faltar en cuentas antiguas).
  nutriologo?: { nombre: string; escuela?: string | null; cedula?: string | null; carrera?: string | null };
}) {
  // Tiempos por fase (se ven en la consola del navegador, F12): sirven para saber qué parte tarda.
  const t0 = performance.now();
  let tPrev = t0;
  const marca = (fase: string) => { const t = performance.now(); console.log(`[PDF] ${fase}: ${Math.round(t - tPrev)} ms`); tPrev = t; };
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  marca("cargar librerías");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 24;
  const ancho = W - 2 * M;

  const columnas = [...DIAS_DIETA.filter((d) => dias[d]?.length), ...Object.keys(dias).filter((d) => !DIAS_DIETA.includes(d) && dias[d]?.length)];
  if (!columnas.length) throw new Error("La dieta no tiene comidas.");
  const colW = ancho / columnas.length;

  const VERDE: [number, number, number] = [4, 120, 87];
  const CLARO: [number, number, number] = [209, 250, 229];
  const GRIS: [number, number, number] = [150, 150, 150];
  const TOPE = M + 22 + 18 + 8; // espacio que ocupan el título y los días en cada página

  // Título y encabezado de días, una sola vez por página.
  const paginas = new Set<number>();
  // Después del menú (recomendaciones, progreso, datos del nutriólogo y firma) ya no se dibuja el recuadro verde ni los días.
  let menuTerminado = false;
  // Se usa la hoja actual del documento: el número que reporta autoTable se equivoca cuando la tabla empieza en una hoja agregada a mano.
  const encabezado = (_n?: number) => {
    if (menuTerminado) return;
    const n = (doc as unknown as { internal: { getCurrentPageInfo(): { pageNumber: number } } }).internal.getCurrentPageInfo().pageNumber;
    if (paginas.has(n)) return;
    paginas.add(n);
    doc.setPage(n);
    doc.setFillColor(...VERDE);
    doc.rect(M, M, ancho, 22, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Menú semanal", M + ancho / 2, M + 15, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`${info.cliente} · ${info.fecha}`, M + ancho - 8, M + 14, { align: "right" });
    if (info.meta) doc.text(`Meta: ${info.meta.kcal} kcal · P ${info.meta.macros.p}% · C ${info.meta.macros.c}% · G ${info.meta.macros.g}%`, M + 8, M + 14);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    columnas.forEach((d, i) => {
      doc.setFillColor(...CLARO);
      doc.setDrawColor(...GRIS);
      doc.setLineWidth(0.4);
      doc.rect(M + i * colW, M + 22, colW, 18, "FD");
      doc.setTextColor(30, 30, 30);
      doc.text(d, M + i * colW + colW / 2, M + 22 + 12, { align: "center" });
    });
  };

  const ultimoY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;

  const momentos = (dias[columnas[0]] ?? []).map((c) => c.momento);
  momentos.forEach((momento, mi) => {
    const celdas = columnas.map((d) => dias[d].find((c) => c.momento === momento) ?? dias[d][mi]);
    const hayNombres = celdas.some((c) => c?.nombre);

    const textoItems = (c?: ComidaDieta) => {
      if (!c) return "";
      if (!c.grupos?.length) return c.detalle ?? ""; // dietas guardadas antes de este formato
      return c.grupos.flatMap((g) => [...(g.titulo ? [`${g.titulo}:`] : []), ...g.items.map((it) => `- ${lineaItem(it)}${it.nutr ? ` (${Math.round(it.nutr.kcal)} kcal)` : ""}`)]).join("\n");
    };

    const body = [
      ...(hayNombres
        ? [celdas.map((c) => ({ content: c?.nombre ?? "", styles: { fontStyle: "bold" as const, lineWidth: { top: 0.4, right: 0.4, bottom: 0, left: 0.4 }, cellPadding: { top: 4, right: 4, bottom: 0, left: 4 } } }))]
        : []),
      celdas.map((c) => ({ content: textoItems(c), styles: { lineWidth: hayNombres ? { top: 0, right: 0.4, bottom: 0.4, left: 0.4 } : 0.4 } })),
    ];

    const opciones = (y: number): UserOptions => ({
      startY: y,
      margin: { top: TOPE, left: M, right: M, bottom: 36 },
      tableWidth: ancho,
      theme: "plain",
      showHead: "firstPage",
      head: [[{ content: momento, colSpan: columnas.length, styles: { halign: "center", fontStyle: "bold", fontSize: 9, fillColor: CLARO, textColor: [30, 30, 30], lineWidth: 0.4, lineColor: GRIS } }]],
      body,
      styles: { font: "helvetica", fontSize: 7.5, cellPadding: { top: 3, right: 4, bottom: 3, left: 4 }, valign: "top", overflow: "linebreak", lineColor: GRIS, textColor: [30, 30, 30] },
      columnStyles: Object.fromEntries(columnas.map((_, i) => [i, { cellWidth: colW }])),
      rowPageBreak: "avoid",
      didDrawPage: (d) => encabezado(d.pageNumber),
    });

    // Se mide la tabla completa en un documento auxiliar muy alto (sin saltos de página). Si no cabe en lo que queda
    // de la hoja, se pasa entera a la siguiente: así el título del tiempo de comida nunca queda solo al final de una página.
    const medidor = new jsPDF({ orientation: "portrait", unit: "pt", format: [W, 6000] });
    autoTable(medidor, { ...opciones(0), margin: { top: 0, left: M, right: M, bottom: 0 }, didDrawPage: undefined });
    const alto = (medidor as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;

    let y0 = ultimoY() === undefined ? TOPE : ultimoY()! + 8;
    if (ultimoY() !== undefined && y0 + alto > H - 36 && alto < H - TOPE - 36) {
      doc.addPage();
      y0 = TOPE;
    }
    autoTable(doc, opciones(y0));
  });

  marca("menú semanal");
  // Nota de medidas al final.
  let y = (ultimoY() ?? TOPE) + 16;
  if (y > H - 30) {
    doc.addPage();
    encabezado(doc.getNumberOfPages());
    y = TOPE + 8;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(30, 30, 30);
  doc.text("Medidas:", M, y);
  doc.setFont("helvetica", "normal");
  doc.text(MEDIDAS_TXT, M + 38, y);
  menuTerminado = true;
  const TOPE_SIGUIENTES = M; // las hojas sin menú no llevan encabezado: se aprovecha todo el espacio

  // Recomendaciones para el paciente: en azul, para distinguirlas del menú (verde), después de la dieta.
  const recomendaciones = (info.recomendaciones ?? []).filter((t) => t.trim());
  if (recomendaciones.length) {
    const AZUL: [number, number, number] = [29, 78, 216];
    const AZUL_OSCURO: [number, number, number] = [30, 58, 138];
    const AZUL_CLARO: [number, number, number] = [239, 246, 255];
    const LINEA: [number, number, number] = [191, 219, 254];
    let inicio = y + 16;
    if (inicio > H - 80) {
      doc.addPage();
      encabezado(doc.getNumberOfPages());
      inicio = TOPE_SIGUIENTES + 8;
    }
    autoTable(doc, {
      startY: inicio,
      margin: { top: TOPE_SIGUIENTES, left: M, right: M, bottom: 36 },
      tableWidth: ancho,
      theme: "plain",
      head: [[{ content: "Recomendaciones para ti", styles: { halign: "left", fontStyle: "bold", fontSize: 10, fillColor: AZUL, textColor: [255, 255, 255], cellPadding: { top: 5, right: 8, bottom: 5, left: 8 } } }]],
      body: recomendaciones.map((t, i) => [{ content: `${i + 1}. ${t}`, styles: { fillColor: AZUL_CLARO, textColor: AZUL_OSCURO } }]),
      styles: { font: "helvetica", fontSize: 9, cellPadding: { top: 4, right: 8, bottom: 4, left: 8 }, valign: "top", overflow: "linebreak", lineColor: LINEA, lineWidth: { top: 0, right: 0.4, bottom: 0.4, left: 0.4 } },
      rowPageBreak: "avoid",
      didDrawPage: (d) => encabezado(d.pageNumber),
    });
  }

  marca("recomendaciones");
  // Progreso del paciente (morado) y firma del nutriólogo, al final del documento.
  let cursor = Math.max(ultimoY() ?? 0, y) + 16;
  const hacerEspacio = (alto: number) => {
    if (cursor + alto <= H - 36) return;
    doc.addPage();
    encabezado(doc.getNumberOfPages());
    cursor = TOPE_SIGUIENTES + 8;
  };

  if (info.progreso) {
    const MORADO: [number, number, number] = [109, 40, 217];
    const MORADO_OSCURO: [number, number, number] = [76, 29, 149];
    const MORADO_CLARO: [number, number, number] = [245, 243, 255];
    const LINEA_M: [number, number, number] = [221, 214, 254];
    const BUENO: [number, number, number] = [4, 120, 87];
    const MALO: [number, number, number] = [185, 28, 28];
    const num = (v: number) => v.toLocaleString("es-MX", { maximumFractionDigits: 1 });
    const { metricas, seguimiento } = info.progreso;
    const filas = seguimiento ? metricas : [];
    hacerEspacio(34 + Math.max(filas.length, 1) * 20);
    const cabeza = (txt: string, span: number) => [[{ content: txt, colSpan: span, styles: { halign: "left" as const, fontStyle: "bold" as const, fontSize: 10, fillColor: MORADO, textColor: [255, 255, 255] as [number, number, number], cellPadding: { top: 5, right: 8, bottom: 5, left: 8 } } }]];
    if (filas.length) {
      autoTable(doc, {
        startY: cursor,
        margin: { top: TOPE_SIGUIENTES, left: M, right: M, bottom: 36 },
        tableWidth: Math.min(ancho, 460),
        theme: "plain",
        head: [...cabeza("Tu progreso: de tu primera consulta a hoy", 4), ["Medida", "Inicio", "Actual", "Cambio"].map((t, i) => ({ content: t, styles: { halign: i ? ("center" as const) : ("left" as const), fontStyle: "bold" as const, fillColor: MORADO_CLARO, textColor: MORADO_OSCURO } }))],
        body: filas.map((m) => {
          const unidad = m.u ? ` ${m.u}` : "";
          const gris = [100, 100, 100] as [number, number, number];
          const dif = m.ini != null && m.act != null ? Math.round((m.act - m.ini) * 10) / 10 : null;
          const mejora = dif === null || dif === 0 || m.mejor === "neutro" ? null : (m.mejor === "baja") === (dif < 0);
          return [
            { content: m.n },
            { content: m.ini == null ? "—" : `${num(m.ini)}${unidad}`, styles: { halign: "center" as const } },
            { content: m.act == null ? "—" : `${num(m.act)}${unidad}`, styles: { halign: "center" as const } },
            { content: dif === null ? "—" : dif === 0 ? "Sin cambio" : `${dif > 0 ? "+" : "−"}${num(Math.abs(dif))}${unidad}`, styles: { halign: "center" as const, fontStyle: "bold" as const, textColor: mejora === null ? gris : mejora ? BUENO : MALO } },
          ];
        }),
        styles: { font: "helvetica", fontSize: 9, cellPadding: { top: 4, right: 8, bottom: 4, left: 8 }, valign: "middle", lineColor: LINEA_M, lineWidth: { top: 0, right: 0.4, bottom: 0.4, left: 0.4 }, textColor: [30, 30, 30] },
        rowPageBreak: "avoid",
        didDrawPage: (d) => encabezado(d.pageNumber),
      });
      cursor = (ultimoY() ?? cursor) + 16;
    } else {
      autoTable(doc, {
        startY: cursor,
        margin: { top: TOPE_SIGUIENTES, left: M, right: M, bottom: 36 },
        tableWidth: Math.min(ancho, 460),
        theme: "plain",
        head: cabeza("Tu progreso", 1),
        body: [[{ content: "Aún no hay medidas de seguimiento para comparar. Aquí verás cómo avanzas cuando tu nutriólogo las registre.", styles: { fillColor: MORADO_CLARO, textColor: MORADO_OSCURO } }]],
        styles: { font: "helvetica", fontSize: 9, cellPadding: { top: 4, right: 8, bottom: 4, left: 8 }, lineColor: LINEA_M, lineWidth: { top: 0, right: 0.4, bottom: 0.4, left: 0.4 } },
        didDrawPage: (d) => encabezado(d.pageNumber),
      });
      cursor = (ultimoY() ?? cursor) + 16;
    }
  }

  // Sección con la información del nutriólogo (gris azulado), antes de la firma.
  if (info.nutriologo?.nombre) {
    const n = info.nutriologo;
    const PIZARRA: [number, number, number] = [51, 65, 85];
    const PIZARRA_CLARO: [number, number, number] = [241, 245, 249];
    const LINEA_P: [number, number, number] = [203, 213, 225];
    const datos: [string, string][] = [["Nombre completo", n.nombre], ...(n.escuela ? [["Escuela", n.escuela] as [string, string]] : []), ...(n.carrera ? [["Carrera estudiada", n.carrera] as [string, string]] : []), ...(n.cedula ? [["Cédula profesional", n.cedula] as [string, string]] : [])];
    hacerEspacio(34 + datos.length * 20);
    autoTable(doc, {
      startY: cursor,
      margin: { top: TOPE_SIGUIENTES, left: M, right: M, bottom: 36 },
      tableWidth: Math.min(ancho, 460),
      theme: "plain",
      head: [[{ content: "Tu nutriólogo", colSpan: 2, styles: { halign: "left", fontStyle: "bold", fontSize: 10, fillColor: PIZARRA, textColor: [255, 255, 255], cellPadding: { top: 5, right: 8, bottom: 5, left: 8 } } }]],
      body: datos.map(([k, v]) => [{ content: k, styles: { fontStyle: "bold", fillColor: PIZARRA_CLARO, cellWidth: 120 } }, { content: v }]),
      styles: { font: "helvetica", fontSize: 9, cellPadding: { top: 4, right: 8, bottom: 4, left: 8 }, valign: "middle", overflow: "linebreak", lineColor: LINEA_P, lineWidth: { top: 0, right: 0.4, bottom: 0.4, left: 0.4 }, textColor: [30, 30, 30] },
      rowPageBreak: "avoid",
      didDrawPage: (d) => encabezado(d.pageNumber),
    });
    cursor = (ultimoY() ?? cursor) + 16;
  }

  marca("progreso y datos del nutriólogo");
  // Firma: espacio en blanco para firmar a mano (al imprimir) y, debajo de la línea, nombre completo y cédula.
  if (info.nutriologo?.nombre) {
    const n = info.nutriologo;
    hacerEspacio(96);
    const ancho_f = 240;
    const x0 = W - M - ancho_f - 20;
    const yLinea = cursor + 52;
    doc.setDrawColor(30, 30, 30);
    doc.setLineWidth(0.8);
    doc.line(x0, yLinea, x0 + ancho_f, yLinea);
    doc.setTextColor(30, 30, 30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(n.nombre, x0 + ancho_f / 2, yLinea + 14, { align: "center", maxWidth: ancho_f });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    let yy = yLinea + 27;
    if (n.carrera) { doc.text(n.carrera, x0 + ancho_f / 2, yy, { align: "center", maxWidth: ancho_f }); yy += 12; }
    if (n.cedula) { doc.text(`Cédula profesional: ${n.cedula}`, x0 + ancho_f / 2, yy, { align: "center" }); yy += 12; }
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text("Firma del nutriólogo", x0 + ancho_f / 2, yy, { align: "center" });
  }

  const archivo = `Dieta ${info.cliente} ${info.fecha}`.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().replace(/\s+/g, " ");
  marca("firma y nombre");
  doc.save(`${archivo}.pdf`);
  marca("guardar archivo");
  console.log(`[PDF] total en el navegador: ${Math.round(performance.now() - t0)} ms`);
}

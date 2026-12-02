import PDFDocument from "pdfkit";
import fs from "fs";

// =================================================================
// REPORTES EN PDF (hoja A4) - una sola función para TODOS los reportes
//
// enviarReportePDF(res, {
//   titulo:   "Reporte de Ventas",
//   filtros:  "Desde 01/11/2026 hasta 19/11/2026 · Método: TODOS",
//   usuario:  "Luis Calizaya",                       // quién lo generó
//   resumen:  [["Total vendido", "Bs. 1200.00"], ...],  // cuadritos arriba (opcional)
//   tablas: [
//     { titulo: "Detalle de cobros",
//       columnas: [{ titulo: "Mesa", ancho: 1, alinear: "left" }, ...],  // ancho = proporción
//       filas: [["5", "Bs. 30.00"], ...] }
//   ]
// })
// =================================================================
const NOMBRE_NEGOCIO = "RESTOBAR SACUR";
const LOGO = "public/img/logoSacur.png";

const MARGEN = 40;
const COLOR_OSCURO = "#101828"; // mismos colores que public/css/Paleta.css
const COLOR_GRIS = "#667085";
const COLOR_ZEBRA = "#f2f4f7";

// Fecha y hora actual para el pie: "19/11/2026 15:42"
function ahoraTexto() {
  const ahora = new Date();
  return ahora.toLocaleDateString("es-BO") + " " + ahora.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
}

// --- Encabezado: logo, negocio, título, filtros ---
function dibujarEncabezado(doc, datos) {
  if (fs.existsSync(LOGO)) {
    // El logo tiene letras blancas: va sobre una base oscura redondeada
    doc.roundedRect(MARGEN, MARGEN - 8, 120, 48, 6).fill(COLOR_OSCURO);
    doc.image(LOGO, MARGEN + 8, MARGEN - 3, { fit: [104, 38] });
  }
  doc.font("Helvetica-Bold").fontSize(16).fillColor(COLOR_OSCURO)
    .text(NOMBRE_NEGOCIO, MARGEN, MARGEN, { align: "right" });
  doc.font("Helvetica").fontSize(9).fillColor(COLOR_GRIS)
    .text(`Generado el ${ahoraTexto()} por ${datos.usuario || "-"}`, { align: "right" });

  doc.moveDown(1.5);
  doc.font("Helvetica-Bold").fontSize(15).fillColor(COLOR_OSCURO).text(datos.titulo, MARGEN);
  if (datos.filtros) {
    doc.font("Helvetica").fontSize(9).fillColor(COLOR_GRIS).text(datos.filtros);
  }
  doc.moveDown(0.8);
}

// --- Resumen: cuadritos con etiqueta y valor (4 por fila) ---
function dibujarResumen(doc, resumen) {
  if (!resumen || resumen.length === 0) return;

  const anchoUtil = doc.page.width - MARGEN * 2;
  const porFila = 4;
  const ancho = (anchoUtil - (porFila - 1) * 8) / porFila;
  const alto = 40;

  resumen.forEach(([etiqueta, valor], i) => {
    if (i % porFila === 0 && i > 0) doc.y += alto + 8;
    const x = MARGEN + (i % porFila) * (ancho + 8);
    const y = doc.y;
    doc.roundedRect(x, y, ancho, alto, 4).fillAndStroke(COLOR_ZEBRA, "#e4e7ec");
    doc.font("Helvetica").fontSize(7.5).fillColor(COLOR_GRIS).text(etiqueta.toUpperCase(), x + 6, y + 6, { width: ancho - 12 });
    doc.font("Helvetica-Bold").fontSize(11).fillColor(COLOR_OSCURO).text(valor, x + 6, y + 20, { width: ancho - 12 });
    doc.y = y; // los cuadritos de una misma fila comparten la altura
  });
  doc.y += alto + 16;
  doc.x = MARGEN;
}

// --- Una fila de la tabla (calcula su alto según el texto más largo) ---
function dibujarFila(doc, celdas, anchos, columnas, opciones) {
  const relleno = 4;
  doc.font(opciones.negrita ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);

  const alto = Math.max(
    ...celdas.map((texto, i) => doc.heightOfString(String(texto ?? ""), { width: anchos[i] - relleno * 2 }))
  ) + relleno * 2;

  // Si no entra en la página, se pasa a la siguiente y se repite el encabezado de la tabla
  if (doc.y + alto > doc.page.height - MARGEN - 20) {
    doc.addPage();
    if (!opciones.esEncabezado) opciones.repetirEncabezado();
  }

  const y = doc.y;
  if (opciones.fondo) {
    doc.rect(MARGEN, y, anchos.reduce((a, b) => a + b, 0), alto).fill(opciones.fondo);
  }

  let x = MARGEN;
  celdas.forEach((texto, i) => {
    doc.fillColor(opciones.colorTexto || COLOR_OSCURO)
      .font(opciones.negrita ? "Helvetica-Bold" : "Helvetica").fontSize(8.5)
      .text(String(texto ?? ""), x + relleno, y + relleno, {
        width: anchos[i] - relleno * 2,
        align: columnas[i].alinear || "left"
      });
    x += anchos[i];
  });
  doc.y = y + alto;
}

// --- Una tabla completa: título, encabezado y filas con "cebra" ---
function dibujarTabla(doc, tabla) {
  const anchoUtil = doc.page.width - MARGEN * 2;
  const sumaProporciones = tabla.columnas.reduce((suma, c) => suma + (c.ancho || 1), 0);
  const anchos = tabla.columnas.map((c) => (anchoUtil * (c.ancho || 1)) / sumaProporciones);

  // El título y el encabezado deben quedar juntos (no al final de una página)
  if (doc.y > doc.page.height - MARGEN - 80) doc.addPage();

  doc.font("Helvetica-Bold").fontSize(11).fillColor(COLOR_OSCURO).text(tabla.titulo, MARGEN);
  doc.moveDown(0.3);

  const encabezado = () =>
    dibujarFila(doc, tabla.columnas.map((c) => c.titulo), anchos, tabla.columnas, {
      negrita: true, fondo: COLOR_OSCURO, colorTexto: "#ffffff", esEncabezado: true
    });
  encabezado();

  if (tabla.filas.length === 0) {
    doc.font("Helvetica").fontSize(9).fillColor(COLOR_GRIS).text("Sin datos para estos filtros.", MARGEN, doc.y + 6);
    doc.moveDown(1.5);
    return;
  }

  tabla.filas.forEach((fila, i) => {
    dibujarFila(doc, fila, anchos, tabla.columnas, {
      fondo: i % 2 === 1 ? COLOR_ZEBRA : null,
      negrita: tabla.ultimaFilaNegrita && i === tabla.filas.length - 1,
      repetirEncabezado: encabezado
    });
  });
  doc.moveDown(1.2);
}

// --- Pie de cada hoja: "Página 1 de 3" ---
function dibujarPies(doc) {
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // permite escribir en el borde sin crear otra hoja
    doc.font("Helvetica").fontSize(8).fillColor(COLOR_GRIS)
      .text(`${NOMBRE_NEGOCIO} · Página ${i + 1} de ${paginas.count}`, MARGEN, doc.page.height - 28, {
        width: doc.page.width - MARGEN * 2, align: "center"
      });
  }
}

// Arma el PDF y lo envía directo al navegador
export function enviarReportePDF(res, datos) {
  const doc = new PDFDocument({ size: "A4", margin: MARGEN, bufferPages: true });

  const nombreArchivo = datos.titulo.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${nombreArchivo}.pdf"`);
  doc.pipe(res);

  dibujarEncabezado(doc, datos);
  dibujarResumen(doc, datos.resumen);
  (datos.tablas || []).forEach((tabla) => dibujarTabla(doc, tabla));
  dibujarPies(doc);

  doc.end();
}

import PDFDocument from "pdfkit";

// =================================================================
// TICKET DE COBRO EN PDF (para impresoras térmicas pequeñas)
//
// ANCHO_MM: 80 para impresoras de 80 mm. Si tu impresora es de 58 mm,
// cambia este número a 58 (todo lo demás se acomoda solo).
// =================================================================
const ANCHO_MM = 80;
const NOMBRE_NEGOCIO = "RESTOBAR SACUR";

const PUNTOS_POR_MM = 72 / 25.4; // el PDF mide en "puntos": 1 mm = 2.83 puntos
const ANCHO = ANCHO_MM * PUNTOS_POR_MM;
const MARGEN = 8;
const ANCHO_UTIL = ANCHO - MARGEN * 2;

// "apagped-00000000012" -> "12"
function numero(codigo) {
  return String(codigo).replace(/^.*?(\d+)$/, "$1").replace(/^0+/, "");
}

// Fecha de la BD -> "19/11/2026"
function fechaCorta(fecha) {
  return new Date(fecha).toLocaleDateString("es-BO", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC"
  });
}

function bs(monto) {
  return "Bs. " + Number(monto).toFixed(2);
}

// El alto del papel depende de cuántos productos hay (no se gasta papel de más):
// ~170 puntos para encabezado y totales + ~32 por producto (alcanza aunque el nombre ocupe 2 líneas)
function altoDelTicket(cantidadProductos) {
  return 170 + cantidadProductos * 32;
}

// Escribe un texto a la izquierda y otro a la derecha en la misma línea
function filaIzqDer(doc, izquierda, derecha, opciones = {}) {
  const y = doc.y;
  doc.text(izquierda, MARGEN, y, { width: ANCHO_UTIL * 0.62, ...opciones });
  const yFinal = doc.y; // por si el texto de la izquierda ocupó 2 líneas
  doc.text(derecha, MARGEN, y, { width: ANCHO_UTIL, align: "right", ...opciones });
  doc.y = Math.max(yFinal, doc.y);
}

// Línea punteada separadora
function separador(doc) {
  doc.moveDown(0.3);
  doc.moveTo(MARGEN, doc.y).lineTo(ANCHO - MARGEN, doc.y).dash(2, { space: 2 }).stroke().undash();
  doc.moveDown(0.5);
}

// Arma el PDF y lo envía directo a la respuesta (res) del navegador
export function enviarTicketPDF(ticket, res) {
  const doc = new PDFDocument({
    size: [ANCHO, altoDelTicket(ticket.productos.length) + (Number(ticket.capgdescue) > 0 ? 40 : 0)],
    margin: MARGEN
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="ticket-${numero(ticket.papgcodpag)}.pdf"`);
  doc.pipe(res);

  // --- Encabezado ---
  doc.font("Helvetica-Bold").fontSize(12).text(NOMBRE_NEGOCIO, { align: "center" });
  doc.font("Helvetica").fontSize(8).text("TICKET DE COBRO", { align: "center" });
  separador(doc);

  doc.fontSize(8);
  filaIzqDer(doc, `Cobro #: ${numero(ticket.papgcodpag)}`, /^\d+$/.test(ticket.camlnummes) ? `Mesa: ${ticket.camlnummes}` : ticket.camlnummes);
  filaIzqDer(doc, `Fecha: ${fechaCorta(ticket.capgfecpag)}`, `Hora: ${String(ticket.capghorpag).slice(0, 5)}`);
  doc.text(`Mesero: ${ticket.mesero || "-"}`, MARGEN);
  doc.text(`Cajero: ${ticket.cajero || "-"}`, MARGEN);
  separador(doc);

  // --- Productos ---
  doc.font("Helvetica-Bold");
  filaIzqDer(doc, "CANT  PRODUCTO", "SUBTOTAL");
  doc.font("Helvetica").moveDown(0.2);
  for (const pro of ticket.productos) {
    const subtotal = Number(pro.cantidad) * Number(pro.capdpreven);
    filaIzqDer(doc, `${pro.cantidad} x ${pro.capdnompro}`, bs(subtotal));
    doc.fontSize(7).fillColor("#555555")
      .text(`     ${bs(pro.capdpreven)} c/u`, MARGEN)
      .fillColor("#000000").fontSize(8);
  }
  separador(doc);

  // --- Totales: consumo - descuento = total ---
  const descuento = Number(ticket.capgdescue) || 0;
  if (descuento > 0) {
    filaIzqDer(doc, "Consumo", bs(ticket.capgsubtot));
    filaIzqDer(doc, ticket.capgmotdes ? `Descuento (${ticket.capgmotdes})` : "Descuento", "- " + bs(descuento));
    doc.moveDown(0.3);
  }
  doc.font("Helvetica-Bold").fontSize(11);
  filaIzqDer(doc, "TOTAL", bs(ticket.capgmontot));
  doc.font("Helvetica").fontSize(8).moveDown(0.3);
  filaIzqDer(doc, "Método de pago", ticket.capgmetpag);
  if (ticket.capgmetpag === "EFECTIVO") {
    filaIzqDer(doc, "Recibido", bs(ticket.capgmonrec));
    filaIzqDer(doc, "Cambio", bs(ticket.capgcambio));
  }
  separador(doc);

  doc.fontSize(9).text("¡Gracias por su visita!", { align: "center" });

  doc.end();
}

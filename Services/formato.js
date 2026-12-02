// =================================================================
// FUNCIONES DE FORMATO COMPARTIDAS (mesero, caja, administrador y reportes)
// =================================================================

// Fecha de hoy en formato "YYYY-MM-DD" (hora local del servidor)
export function hoy() {
  return new Date().toLocaleDateString("sv");
}

// Fecha de la BD -> "19/11/2026"
export function fechaCorta(fecha) {
  return new Date(fecha).toLocaleDateString("es-BO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC"
  });
}

// 12.5 -> "Bs. 12.50"
export function bs(monto) {
  return "Bs. " + Number(monto || 0).toFixed(2);
}

// "apedpro-00000000012" -> "12"
export function numero(codigo) {
  return String(codigo).replace(/^.*?(\d+)$/, "$1").replace(/^0+/, "");
}

// Estado de UNA parte del pedido (cocina o bar):
//   activa = true  -> su estado (ESPERA, EN_PREPARACION, LISTO, ENTREGADO)
//   activa = false -> "CANCELADO"
//   activa = null  -> null (el pedido nunca tuvo esa parte)
export function estadoSeccion(activa, estado) {
  if (activa === true) return estado;
  if (activa === false) return "CANCELADO";
  return null;
}

// Texto para mostrar cada estado
export const TEXTO_ESTADO = {
  ESPERA: "EN ESPERA",
  EN_PREPARACION: "EN PREPARACIÓN",
  LISTO: "LISTO",
  ENTREGADO: "ENTREGADO",
  CANCELADO: "CANCELADO"
};

// =================================================================
// TIPOS DE PEDIDO: de mesa, para llevar o delivery
// =================================================================
export const TIPO_LOCAL = "LOCAL";
export const TIPO_LLEVAR = "LLEVAR";
export const TIPO_DELIVERY = "DELIVERY";

// Los pedidos para llevar y delivery no tienen mesa: usan estas dos "mesas especiales"
// (se crean con extras/crearModuloDelivery.js; no aparecen en las listas de mesas)
export const MESA_PARA_LLEVAR = "amesloc-PARALLEVAR";
export const MESA_DELIVERY = "amesloc-DELIVERY";

// Código de la "mesa especial" que le toca a cada tipo de pedido
export function mesaDelTipo(tipo) {
  if (tipo === TIPO_LLEVAR) return MESA_PARA_LLEVAR;
  if (tipo === TIPO_DELIVERY) return MESA_DELIVERY;
  return null; // LOCAL: la mesa la elige el mesero
}

// Texto que se ve en el encabezado de una tarjeta:
//   "5"                  -> "MESA 5"
//   "PARA LLEVAR - JUAN" -> "PARA LLEVAR - JUAN"   (no es un número: se deja igual)
export function etiquetaMesa(valor) {
  return /^\d+$/.test(String(valor)) ? `MESA ${valor}` : String(valor || "S/N");
}

// datosMesa llega como texto JSON desde un input oculto de la pantalla de productos.
// Devuelve el objeto, o null si el texto no es válido.
export function leerDatosMesa(datosMesa) {
  try {
    return typeof datosMesa === "string" ? JSON.parse(datosMesa) : datosMesa;
  } catch {
    return null;
  }
}

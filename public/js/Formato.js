/* ============================================================
   FUNCIONES DE FORMATO DEL NAVEGADOR (las usan las tarjetas que se arman en el cliente)
   Igual que etiquetaMesa() de Services/formato.js en el servidor.
   ============================================================ */

// Texto del encabezado de una tarjeta:
//   "5"                  -> "MESA 5"
//   "PARA LLEVAR - JUAN" -> "PARA LLEVAR - JUAN"   (no es un número: se deja igual)
function etiquetaMesa(valor) {
  return /^\d+$/.test(String(valor)) ? `MESA ${valor}` : String(valor || "S/N");
}

/* ------------------------------------------------------------
   TIEMPO DE ESPERA DE CADA PEDIDO (cocina, bar y pedidos listos)
   Toda hora con data-hora="14:50:12" se muestra como "14:50 · hace 12 min"
   y se pone ámbar/rojo si el pedido lleva mucho esperando.
   Se actualiza sola cada 30 segundos y cada vez que llegan tarjetas nuevas.
   ------------------------------------------------------------ */
const MINUTOS_AVISO = 15;   // desde aquí se pinta ámbar
const MINUTOS_DEMORA = 30;  // desde aquí se pinta rojo

function minutosDesde(hora) {
  if (!/^\d{1,2}:\d{2}/.test(String(hora))) return null; // sin hora válida: no se muestra nada
  const [h, m, s] = String(hora).split(":").map(Number);
  const inicio = new Date();
  inicio.setHours(h, m, s || 0, 0);
  let minutos = Math.floor((Date.now() - inicio.getTime()) / 60000);
  if (minutos < 0) minutos += 24 * 60; // el pedido es de antes de medianoche
  return minutos;
}

function textoEspera(minutos) {
  if (minutos < 1) return "recién";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  return `hace ${horas} h ${minutos % 60} min`;
}

function actualizarTiemposDeEspera() {
  document.querySelectorAll("[data-hora]").forEach((el) => {
    const minutos = minutosDesde(el.dataset.hora);
    if (minutos === null) return;
    const texto = `${String(el.dataset.hora).slice(0, 5)} · ${textoEspera(minutos)}`;
    if (el.textContent !== texto) el.textContent = texto; // solo si cambió (evita avisos de cambio sin fin)
    el.classList.toggle("espera-aviso", minutos >= MINUTOS_AVISO && minutos < MINUTOS_DEMORA);
    el.classList.toggle("espera-demora", minutos >= MINUTOS_DEMORA);
  });
}

setInterval(actualizarTiemposDeEspera, 30000);
document.addEventListener("DOMContentLoaded", () => {
  actualizarTiemposDeEspera();
  // Cuando se cambia de pestaña o llega un pedido por socket, el contenido cambia: se actualiza
  let pendiente = null;
  new MutationObserver(() => {
    clearTimeout(pendiente);
    pendiente = setTimeout(actualizarTiemposDeEspera, 50);
  }).observe(document.body, { childList: true, subtree: true });
});

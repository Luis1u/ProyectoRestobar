import { io } from "/socket.io/socket.io.esm.min.js";
const socket = io();

// TIEMPO REAL: cualquier cambio en pedidos o cobros recarga la pestaña abierta
// (pedido nuevo, editado, cancelado, en preparación, listo, entregado,
//  mesa cobrada por otro cajero, cobro corregido...).
// Se espera un momento por si llegan varios avisos juntos (ej. cocina y bar).
let espera = null;
function recargar() {
  clearTimeout(espera);
  espera = setTimeout(recargarPestanaActual, 300);
}

[
  "estadoPedidoCambiado",
  "nuevoPedidoCocina", "nuevoPedidoBar",
  "pedidoActualizadoCocina", "pedidoActualizadoBar",
  "pedidoCanceladoCocina", "pedidoCanceladoBar",
  "mesaCobrada", "cobroCorregido"
].forEach((evento) => socket.on(evento, recargar));

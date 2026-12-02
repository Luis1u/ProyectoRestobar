import { io } from "/socket.io/socket.io.esm.min.js";
const socket = io();

// TIEMPO REAL del administrador:
// si está viendo el RESUMEN o los PEDIDOS DE HOY y cambia algo (pedido nuevo,
// editado, cancelado, estado, cobro, mesa, stock...), esa pantalla se recarga sola.
// En las demás pantallas (formularios, listas) no se hace nada para no borrar lo que escribe.
let espera = null;
function recargarSiCorresponde() {
  clearTimeout(espera);
  espera = setTimeout(() => {
    if (document.getElementById("resumen-admin")) ActualizarContenido("/administrador/resumen");
    else if (document.getElementById("pedidos-admin")) ActualizarContenido("/administrador/pedidos");
  }, 500); // se espera medio segundo por si llegan varios avisos juntos
}

[
  "estadoPedidoCambiado",
  "nuevoPedidoCocina", "nuevoPedidoBar",
  "pedidoActualizadoCocina", "pedidoActualizadoBar",
  "pedidoCanceladoCocina", "pedidoCanceladoBar",
  "estadoMesaCambiado", "stockActualizado",
  "mesaCobrada", "cobroCorregido"
].forEach((evento) => socket.on(evento, recargarSiCorresponde));

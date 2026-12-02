import { io } from "/socket.io/socket.io.esm.min.js";
const socket = io();

const lista = document.getElementById("lista-historial");

// Trae del servidor los pedidos de HOY del mesero
function cargarHistorial() {
  fetch("/mesero/historial/lista", {
    headers: { "X-Requested-With": "XMLHttpRequest" }
  })
    .then((respuesta) => {
      if (!respuesta.ok) throw new Error("Error en la respuesta");
      return respuesta.text();
    })
    .then((html) => (lista.innerHTML = html))
    .catch((error) => {
      console.error(error);
      lista.innerHTML = `<div class="sin-pedidos"><h3>No se pudo cargar el historial.</h3></div>`;
    });
}

cargarHistorial();

// TIEMPO REAL: si algún pedido cambia (nuevo, editado, cancelado, en preparación,
// listo, entregado...) se recarga la lista.
// Se espera un momento por si llegan varios avisos juntos (ej. cocina y bar).
let espera = null;
function recargar() {
  clearTimeout(espera);
  espera = setTimeout(cargarHistorial, 300);
}

[
  "estadoPedidoCambiado",
  "nuevoPedidoCocina", "nuevoPedidoBar",
  "pedidoActualizadoCocina", "pedidoActualizadoBar",
  "pedidoCanceladoCocina", "pedidoCanceladoBar",
  "mesaCobrada" // caja cobró una mesa
].forEach((evento) => socket.on(evento, recargar));

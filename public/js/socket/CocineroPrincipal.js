import { io } from "/socket.io/socket.io.esm.min.js";
const socket = io();

/* ============================================================
   FUNCIONES DE APOYO
   ============================================================ */

// true si el cocinero está mirando la pestaña "EN ESPERA" (el 1er botón)
function estaEnPestanaEspera() {
  const primerBoton = document.querySelectorAll(".boton-filtro")[0];
  return primerBoton && primerBoton.classList.contains("activo");
}

// Devuelve el contenedor de tarjetas (.pedidos). Si no existe (no había
// pedidos), quita el aviso "No hay pedidos" y lo crea.
function obtenerGrillaPedidos() {
  let grilla = document.querySelector("#contenedor-pedidos .pedidos");
  if (!grilla) {
    document.querySelector(".sin-pedidos")?.remove();
    grilla = document.createElement("div");
    grilla.className = "pedidos";
    document.getElementById("contenedor-pedidos").appendChild(grilla);
  }
  return grilla;
}

// Evita que una nota con < > rompa la tarjeta
function esc(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}

// Recarga la pestaña que el usuario tiene abierta (EN ESPERA, EN PREPARACIÓN o LISTOS)
function recargarPestanaActual() {
  document.querySelector(".boton-filtro.activo")?.click();
}

// Arma el HTML de una tarjeta de pedido (igual que PedidosEspera.ejs)
function crearTarjetaPedido(pedido) {
  let productosHTML = `<div class="sin-productos">Sin productos</div>`;
  if (pedido.productos && pedido.productos.length > 0) {
    productosHTML = pedido.productos
      .map(
        (prod) => `
        <div class="producto">
          <div class="producto-nombre">
            <span class="cantidad">${prod.cadpcandet}x</span>
            <span class="nombre">${esc(prod.capdnompro)}</span>
          </div>
          ${prod.cadpnotdet ? `<div class="observacion"><span class="observacion-etiqueta">Nota:</span> ${esc(prod.cadpnotdet)}</div>` : ""}
        </div>`
      )
      .join("");
  }

  // "apedpro-00000000012" -> "12"
  const numPedido = String(pedido.codigo).replace(/^.*?(\d+)$/, "$1").replace(/^0+/, "");

  return `
    <article class="pedido" id="tarjeta-${pedido.codigo}">
      <div class="mesa">${esc(etiquetaMesa(pedido.mesa))}</div>
      <div class="datos">
        <div class="dato"><span>Pedido</span><strong>#${numPedido}</strong></div>
        <div class="dato"><span>Mesero</span><strong>${esc(pedido.meseroNombre)} ${esc(pedido.meseroApellido)}</strong></div>
        ${pedido.nroPersonas > 0 ? `<div class="dato"><span>Personas</span><strong>${pedido.nroPersonas}</strong></div>` : ""}
        <div class="dato"><span>Hora</span><strong data-hora="${pedido.hora}">${String(pedido.hora).slice(0, 5)}</strong></div>
      </div>
      <div class="productos">
        <div class="productos-titulo">PRODUCTOS</div>
        ${productosHTML}
      </div>
      <button class="btn-tomar" onclick="cambiarEstado('/cocinero/estadoAPreparacion/${pedido.codigo}')">
        Marcar en preparación
      </button>
    </article>`;
}

// Quita una tarjeta con una pequeña animación
function quitarTarjeta(codigoPedido) {
  const tarjeta = document.getElementById(`tarjeta-${codigoPedido}`);
  if (!tarjeta) return;

  tarjeta.style.transition = "all 0.5s ease";
  tarjeta.style.opacity = "0";
  tarjeta.style.transform = "scale(0.9)";
  setTimeout(() => {
    tarjeta.remove();
    verificarSiNoHayPedidos();
  }, 500);
}

// Si ya no quedan tarjetas, recarga la pestaña abierta para mostrar "No hay pedidos"
function verificarSiNoHayPedidos() {
  const grilla = document.querySelector("#contenedor-pedidos .pedidos");
  if (grilla && grilla.children.length === 0) recargarPestanaActual();
}

/* ============================================================
   EVENTOS QUE LLEGAN DEL SERVIDOR
   ============================================================ */

// Un mesero hizo un pedido nuevo (o agregó comida a uno existente)
socket.on("nuevoPedidoCocina", ({ nuevoPedidoCocina }) => {
  if (!nuevoPedidoCocina || nuevoPedidoCocina.length === 0) return;
  if (!estaEnPestanaEspera()) return; // en otras pestañas no se muestra

  const pedido = nuevoPedidoCocina[0];
  if (document.getElementById(`tarjeta-${pedido.codigo}`)) return; // ya está

  obtenerGrillaPedidos().insertAdjacentHTML("beforeend", crearTarjetaPedido(pedido));
});

// Un mesero MODIFICÓ un pedido que sigue en espera: se reemplaza en su lugar
socket.on("pedidoActualizadoCocina", ({ pedido }) => {
  const tarjeta = document.getElementById(`tarjeta-${pedido.codigo}`);
  if (!tarjeta) return;

  tarjeta.outerHTML = crearTarjetaPedido(pedido);

  // Resaltar la tarjeta unos segundos para que el cocinero lo note
  const nueva = document.getElementById(`tarjeta-${pedido.codigo}`);
  nueva.classList.add("pedido-modificado");
  setTimeout(() => nueva.classList.remove("pedido-modificado"), 6000);
});

// El mesero canceló (o vació) la comida de un pedido
socket.on("pedidoCanceladoCocina", (codigoPedido) => {
  quitarTarjeta(codigoPedido);
});

// Un pedido de COCINA cambió de estado (otro usuario, o el mesero lo entregó)
socket.on("estadoPedidoCambiado", ({ idPedido, zona, estado }) => {
  if (zona !== "COCINA") return;

  if (estaEnPestanaEspera()) {
    if (estado === "EN_PREPARACION") quitarTarjeta(idPedido); // alguien lo tomó
    if (estado === "ESPERA") recargarPestanaActual(); // lo devolvieron a espera
    return;
  }

  // En "EN PREPARACIÓN" o "LISTOS": se recarga la pestaña para ver el cambio
  // (ej. un pedido ENTREGADO muestra la etiqueta y ya no tiene botón de volver)
  recargarPestanaActual();
});

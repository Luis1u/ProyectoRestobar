/* ============================================================
   STOCK EN TIEMPO REAL (cuando otro mesero hace un pedido)
   ============================================================ */

// Guarda el stock más reciente de cada producto: { codigo: stock }
const stockActual = {};

// Estilos del destello cuando cambia el stock (se agregan solos, no hace falta tocar el CSS)
const estilosStock = document.createElement("style");
estilosStock.textContent = `
  .stock-cambio { display: inline-block; animation: destello 0.8s; }
  @keyframes destello {
    0%   { background: var(--c-aviso-suave); transform: scale(1.2); }
    100% { background: transparent; transform: scale(1); }
  }
  .stock-agotado { color: var(--c-peligro); font-weight: bold; }
  .tarjeta-bloque.agotado { opacity: 0.5; }
  .btn-mas:disabled { opacity: 0.4; cursor: not-allowed; }
`;
document.head.appendChild(estilosStock);

// Aviso corto arriba de la pantalla (usa notificar() de Dialogo.js, mismo diseño en todo el sistema)
function mostrarAviso(texto) {
  notificar(texto);
}

// Cuando se carga una categoría, el servidor ya trae el stock real: lo guardamos
function guardarStockDeLaLista() {
  document.querySelectorAll("#contenedor-productos [data-codigo]").forEach((tarjeta) => {
    stockActual[tarjeta.dataset.codigo] = Number(tarjeta.dataset.stock);
  });
}

// Aplica un nuevo stock en la lista de productos y en el carrito
function actualizarStockEnPantalla(codigo, stock) {
  stockActual[codigo] = stock;

  // 1. Actualizar la tarjeta del producto (si se está viendo esa categoría)
  const tarjeta = document.querySelector(
    `#contenedor-productos [data-codigo="${codigo}"]`
  );
  if (tarjeta) {
    const textoStock = tarjeta.querySelector(".stock");
    const boton = tarjeta.querySelector(".btn-mas");
    tarjeta.dataset.stock = stock;
    textoStock.textContent = stock > 0 ? "Stock: " + stock : "AGOTADO";
    textoStock.classList.toggle("stock-bajo", stock <= 5);
    textoStock.classList.toggle("stock-agotado", stock <= 0);
    tarjeta.classList.toggle("agotado", stock <= 0);
    boton.disabled = stock <= 0;

    // Destello para que se note que cambió
    textoStock.classList.add("stock-cambio");
    setTimeout(() => textoStock.classList.remove("stock-cambio"), 800);
  }

  // 2. Revisar si ese producto está en el carrito de este mesero
  const producto = carrito.find((pro) => pro.codigo == codigo);
  if (!producto) return;

  // Máximo = stock libre + lo que este pedido ya tenía apartado (solo al editar)
  producto.stock = stock + reservadoDe(codigo);

  if (producto.stock <= 0) {
    // Se agotó: se quita del carrito
    carrito = carrito.filter((pro) => pro.codigo != codigo);
    mostrarAviso(`"${producto.nombre}" se agotó y se quitó de tu pedido.`);
  } else if (producto.cantidadCompra > producto.stock) {
    // Quedan menos de los que tenía: se ajusta la cantidad
    producto.cantidadCompra = producto.stock;
    producto.subtotal = producto.cantidadCompra * producto.precio;
    mostrarAviso(`Solo quedan ${producto.stock} de "${producto.nombre}". Se ajustó tu pedido.`);
  }

  actualizarCarrito();
}

// Escuchar los avisos del servidor
if (typeof io !== "undefined") {
  const socket = io();

  socket.on("stockActualizado", (datos) => {
    datos.productos.forEach((p) => {
      actualizarStockEnPantalla(String(p.codigo), Number(p.stock));
    });
  });

  // Solo al EDITAR: si cocina o bar toma este pedido mientras el mesero lo
  // está cambiando, se avisa y se recarga con lo que todavía se puede editar.
  socket.on("estadoPedidoCambiado", ({ idPedido, zona, estado }) => {
    const datosMesa = JSON.parse(document.getElementById("datosMesa").value);
    if (!datosMesa.idPedido || datosMesa.idPedido !== idPedido) return;
    if (estado === "ESPERA") return;

    const quien = zona === "COCINA" ? "La cocina" : "El bar";
    mostrarAviso(`${quien} acaba de tomar este pedido. Recargando...`);
    setTimeout(() => window.location.reload(), 2500);
  });
}
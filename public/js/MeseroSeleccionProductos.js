/* ============================================================
   CARRITO DEL MESERO (nuevo pedido, editar pedido y pedido adicional)
   ============================================================ */

// Productos elegidos: [{ codigo, nombre, precio, cantidadCompra, subtotal, nota, stock }]
let carrito = [];

// Solo al EDITAR: cuánto de cada producto ya tenía apartado el pedido.
// Ese stock "es nuestro", así que se suma al stock libre para saber el máximo.
// { codigo: cantidad }
const reservadoPedido = {};

// Cantidad que este pedido ya tenía reservada de un producto (0 si es nuevo)
function reservadoDe(codigo) {
  return reservadoPedido[codigo] || 0;
}

// Evita que una nota o un nombre con < > " rompa el HTML
function escaparHTML(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML.replace(/"/g, "&quot;");
}

// Al abrir la pantalla: si venimos de EDITAR, el carrito empieza con lo que ya tenía el pedido
document.addEventListener("DOMContentLoaded", () => {
  const inicial = JSON.parse(document.getElementById("carritoInicial").value || "[]");
  inicial.forEach((pro) => (reservadoPedido[pro.codigo] = pro.reservado || 0));
  carrito = inicial;
  actualizarCarrito();

  // Abrir la primera categoría para que se vean productos de una vez
  document.querySelector(".btn-categoria")?.click();
  // (El aviso NO se muestra solo: el mesero lo ve tocando el icono de aviso)
});

// Cerrar el aviso al tocar en cualquier otra parte de la pantalla
document.addEventListener("click", (evento) => {
  const avisoInfo = document.querySelector(".aviso-info[open]");
  if (avisoInfo && !avisoInfo.contains(evento.target)) avisoInfo.open = false;
});

// Última categoría pedida: si el mesero toca otra rápido, la respuesta vieja se ignora
let urlCategoriaActual = "";

// Pinta la categoría elegida y trae sus productos del servidor
function cargarProductosPorCategoria(url, btnCat) {
  urlCategoriaActual = url;
  document.querySelector(".btn-categoria.activa")?.classList.remove("activa");
  btnCat.classList.add("activa");

  fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error("Error al obtener la respuesta del servidor");
      return response.text();
    })
    .then((html) => {
      if (url !== urlCategoriaActual) return; // ya eligió otra categoría
      document.getElementById("contenedor-productos").innerHTML = html;
      guardarStockDeLaLista();
    })
    .catch((error) => {
      console.error("Ocurrió un error:", error);
      document.getElementById("contenedor-productos").innerHTML =
        `<p style="color: var(--c-peligro); padding: 10px;">No se pudo cargar la información.</p>`;
    });
}

// Suma o resta 1 a un producto del carrito (si llega a 0, se quita)
function cambiarCantidad(codigo, cambio) {
  const producto = carrito.find((pro) => pro.codigo == codigo);
  if (!producto) return;

  const nuevaCantidad = producto.cantidadCompra + cambio;

  if (nuevaCantidad > producto.stock) {
    mostrarAviso(`No hay suficiente stock. Máximo: ${producto.stock}`);
    return;
  }
  if (nuevaCantidad <= 0) {
    eliminarProducto(codigo);
    return;
  }

  producto.cantidadCompra = nuevaCantidad;
  producto.subtotal = producto.cantidadCompra * producto.precio;
  actualizarCarrito();
}

// Quita un producto completo del carrito
function eliminarProducto(codigo) {
  carrito = carrito.filter((pro) => pro.codigo != codigo);
  actualizarCarrito();
}

// Guarda la nota que escribe el mesero (ej. "SIN CEBOLLA")
function actualizarNota(codigo, textoNota) {
  const producto = carrito.find((pro) => pro.codigo == codigo);
  if (producto) producto.nota = textoNota;
}

/* ---------- EDITOR DE NOTAS ----------
   La nota se escribe en una caja ARRIBA de la pantalla (#editor-nota),
   así el teclado del celular nunca la tapa. */
let codigoNotaAbierta = null;

// Abre la caja con la nota actual del producto
function abrirNota(codigo) {
  const producto = carrito.find((pro) => pro.codigo == codigo);
  if (!producto) return;

  codigoNotaAbierta = codigo;
  document.getElementById("editor-nota-titulo").textContent = "Nota para " + producto.nombre;
  const caja = document.getElementById("editor-nota-texto");
  caja.value = producto.nota || "";
  document.getElementById("editor-nota").hidden = false;
  caja.focus();
}

// Botón "Listo" (o Enter): guarda la nota y cierra
function guardarNota() {
  const texto = document.getElementById("editor-nota-texto").value.trim().toUpperCase();
  actualizarNota(codigoNotaAbierta, texto);
  cerrarNota();
  actualizarCarrito();
}

// Botón "Cancelar": cierra sin guardar
function cerrarNota() {
  document.getElementById("editor-nota-texto").blur(); // cierra el teclado
  document.getElementById("editor-nota").hidden = true;
  codigoNotaAbierta = null;
}

// Vuelve a dibujar el detalle del carrito y el total
function actualizarCarrito() {
  const contenedor = document.getElementById("contenedor-detalle");
  const cajaTotal = document.getElementById("txt-total");
  if (!contenedor || !cajaTotal) return;

  if (carrito.length === 0) {
    contenedor.innerHTML = `<p class="texto-ayuda">El carrito está vacío.</p>`;
    cajaTotal.textContent = "Bs. 0.00";
    return;
  }

  let totalGeneral = 0;
  let html = "";

  carrito.forEach((pro) => {
    totalGeneral += pro.subtotal;
    html += `
      <div class="item-carrito">
        <button class="btn-eliminar" title="Eliminar producto" onclick="eliminarProducto('${pro.codigo}')"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>

        <div class="info-producto">
          <strong>${escaparHTML(pro.nombre)}</strong><br>
          Precio: Bs. ${Number(pro.precio).toFixed(2)}
        </div>

        <div class="controles-cantidad">
          <span>Cantidad:</span>
          <button class="btn-cantidad" onclick="cambiarCantidad('${pro.codigo}', -1)">-</button>
          <strong>${pro.cantidadCompra}</strong>
          <button class="btn-cantidad" onclick="cambiarCantidad('${pro.codigo}', 1)" ${pro.cantidadCompra >= pro.stock ? "disabled" : ""}>+</button>
        </div>

        <div><strong>Subtotal:</strong> Bs. ${Number(pro.subtotal).toFixed(2)}</div>

        <button type="button" class="btn-nota ${pro.nota ? "con-nota" : ""}" onclick="abrirNota('${pro.codigo}')">
          ${pro.nota ? "Nota: " + escaparHTML(pro.nota) : "+ Añadir nota"}
        </button>
      </div>`;
  });

  contenedor.innerHTML = html;
  cajaTotal.textContent = "Bs. " + totalGeneral.toFixed(2);
}

// Botón "+" de la tarjeta de un producto
function AgregarAlPedido(codigo, stockVal, precioVal, nombre) {
  const precioNum = Number(precioVal) || 0;

  // Stock libre: el más nuevo que llegó por socket, o el que trajo la lista
  const stockLibre = stockActual[codigo] !== undefined ? stockActual[codigo] : Number(stockVal) || 0;
  // Máximo que puede pedir = stock libre + lo que el pedido ya tenía apartado
  const maximo = stockLibre + reservadoDe(codigo);

  if (maximo <= 0) {
    mostrarAviso("Este producto está agotado");
    return;
  }

  const productoExistente = carrito.find((pro) => pro.codigo == codigo);

  if (productoExistente) {
    productoExistente.stock = maximo;
    if (productoExistente.cantidadCompra >= maximo) {
      mostrarAviso(`No hay suficiente stock. Máximo: ${maximo}`);
      return;
    }
    productoExistente.cantidadCompra += 1;
    productoExistente.subtotal = productoExistente.cantidadCompra * productoExistente.precio;
  } else {
    carrito.push({
      codigo: codigo,
      nombre: nombre,
      stock: maximo,
      precio: precioNum,
      cantidadCompra: 1,
      subtotal: precioNum,
      nota: ""
    });
  }

  actualizarCarrito();
}

// Envía el carrito al servidor (guardar nuevo o guardar cambios)
function enviarPedido(url) {
  if (carrito.length === 0) {
    avisar('Agrega al menos un producto. Si quieres anular el pedido usa "Cancelar Pedido".', "aviso", "El pedido está vacío");
    return;
  }

  const boton = document.getElementById("btn-enviar-pedido");
  boton.disabled = true; // evita doble envío

  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productos: carrito,
      datosMesa: document.getElementById("datosMesa").value
    })
  })
    .then((response) => {
      if (!response.ok) throw new Error("Error en la respuesta de la red");
      return response.json();
    })
    .then(async (data) => {
      if (data.success) {
        await mostrarWhatsApp(data.whatsapp); // solo el delivery trae WhatsApp
        window.location.href = data.url;
        return;
      }
      boton.disabled = false;

      // Faltó stock: se ajusta el carrito y el mesero sigue en la pantalla
      if (data.tipo === "SIN_STOCK") {
        const detalle = data.faltantes
          .map((f) => `${f.nombre}: pediste ${f.pedido}, quedan ${f.disponible}`)
          .join("\n");
        avisar(`${detalle}\n\nSe ajustó tu pedido a lo que queda.`, "error", data.mensaje);

        data.faltantes.forEach((f) => {
          const p = carrito.find((x) => x.codigo == f.codigo);
          if (!p) return;
          p.stock = f.disponible;
          if (f.disponible <= 0) {
            carrito = carrito.filter((x) => x.codigo != f.codigo);
          } else {
            p.cantidadCompra = f.disponible;
            p.subtotal = p.cantidadCompra * p.precio;
          }
        });
        actualizarCarrito();
        return;
      }

      // Cocina/bar tomó el pedido mientras se editaba: recargar con lo que queda editable
      if (data.tipo === "YA_TOMADO") {
        await avisar(data.mensaje, "aviso", "El pedido cambió");
        window.location.reload();
        return;
      }

      await avisar(data.mensaje || "No se pudo guardar el pedido.", "error");
      if (data.url) window.location.href = data.url;
    })
    .catch((error) => {
      boton.disabled = false;
      console.error("Error al procesar la solicitud:", error);
      avisar("Revisa la conexión a internet e inténtalo de nuevo.", "error", "Sin conexión");
    });
}

/* ============================================================
   CAJERO: pestañas, ventana de cobro (con descuento) y ticket
   ============================================================ */

let ban = false;
// Última pestaña pedida: si llega una respuesta vieja (de otra pestaña), se ignora
let urlActual = "";

// Carga una pestaña (POR COBRAR / COBRADOS HOY) dentro del contenedor
function cargarPedidos(url, btnCat) {
  urlActual = url;
  if (ban) {
    document.querySelector(".boton-filtro.activo")?.classList.remove("activo");
  }
  btnCat.classList.add("activo");
  ban = true;

  fetch(url, { headers: { "X-Requested-With": "XMLHttpRequest" } })
    .then((response) => {
      if (!response.ok) throw new Error("Error en la respuesta");
      return response.text();
    })
    .then((html) => {
      if (url !== urlActual) return; // el usuario ya cambió de pestaña
      document.getElementById("contenedor-pedidos").innerHTML = html;
    })
    .catch((error) => {
      console.error("Error:", error);
      document.getElementById("contenedor-pedidos").innerHTML =
        `<p style="color: var(--c-peligro); text-align: center; padding: 20px;">No se pudieron cargar los datos.</p>`;
    });
}

// Recarga la pestaña que el cajero tiene abierta
function recargarPestanaActual() {
  document.querySelector(".boton-filtro.activo")?.click();
}

// Carga inicial: POR COBRAR
document.addEventListener("DOMContentLoaded", () => {
  const btnInicial = document.querySelector(".boton-filtro");
  if (btnInicial) cargarPedidos("/cajero/porCobrar", btnInicial);
});

/* ---------- VENTANA DE COBRO ----------
   Sirve para COBRAR una mesa o para CORREGIR un cobro ya hecho.
   cobroActual = { modo: "COBRAR" | "CORREGIR", codMesa, codPedido, codPago, titulo, subtotal, total }
   titulo = "MESA 5", "PARA LLEVAR - JUAN" o "DELIVERY - JUAN"
   La cuenta siempre es:  total = subtotal (consumo) - descuento
   (el servidor vuelve a calcular todo; aquí es solo para que el cajero lo vea) */
let cobroActual = null;

function bs(monto) {
  return "Bs. " + Number(monto).toFixed(2);
}

function redondear(numero) {
  return Math.round(Number(numero) * 100) / 100;
}

// Método elegido: "EFECTIVO", "QR" o "TARJETA"
function metodoElegido() {
  return document.querySelector('input[name="metodo"]:checked').value;
}

// Tipo de descuento elegido: "BS" o "PORCENTAJE"
function tipoDescuento() {
  return document.querySelector('input[name="tipoDescuento"]:checked').value;
}

// Calcula el descuento en Bs. y si es válido (mismas reglas que el servidor)
function calcularDescuento() {
  const valor = Number(document.getElementById("descuento-valor").value) || 0;
  const subtotal = cobroActual.subtotal;
  if (valor < 0) return { monto: 0, error: "El descuento no puede ser negativo" };
  if (tipoDescuento() === "PORCENTAJE" && valor > 100) return { monto: 0, error: "El descuento no puede pasar del 100%" };
  const monto = redondear(tipoDescuento() === "PORCENTAJE" ? (subtotal * valor) / 100 : valor);
  if (monto > subtotal) return { monto: 0, error: "El descuento es mayor que la cuenta" };
  return { monto, error: null };
}

// Lo que se manda al servidor sobre el descuento
function datosDescuento() {
  return {
    tipo: tipoDescuento(),
    valor: Number(document.getElementById("descuento-valor").value) || 0,
    motivo: document.getElementById("descuento-motivo").value
  };
}

// Botones 5% / 10% / 15% / Sin descuento
function descuentoRapido(porcentaje) {
  document.querySelector('input[name="tipoDescuento"][value="PORCENTAJE"]').checked = true;
  document.getElementById("descuento-valor").value = porcentaje || "";
  if (!porcentaje) document.getElementById("descuento-motivo").value = "";
  actualizarVentanaCobro();
}

// Botones de billetes: monto exacto y los billetes que alcanzan para el total
function pintarBilletes(total) {
  const opciones = [total];
  for (const billete of [10, 20, 50, 100, 200]) {
    const monto = Math.ceil(total / billete) * billete; // el billete (o varios) que alcanza
    if (monto > total && !opciones.includes(monto)) opciones.push(monto);
  }
  document.getElementById("billetes").innerHTML = opciones
    .slice(0, 5)
    .map((monto, i) => `<button type="button" onclick="elegirBillete(${monto})">${i === 0 ? "Exacto" : bs(monto)}</button>`)
    .join("");
}

function elegirBillete(monto) {
  document.getElementById("cobro-recibido").value = monto.toFixed(2);
  actualizarVentanaCobro();
}

// Abre la ventana con los datos de la mesa o del cobro
function abrirVentana(datos, metodo, recibido, titulo, textoBoton, descuento = 0, motivo = "") {
  cobroActual = datos;
  document.getElementById("cobro-titulo").textContent = titulo;
  document.getElementById("cobro-subtotal").textContent = bs(datos.subtotal);
  document.querySelector(`input[name="metodo"][value="${metodo}"]`).checked = true;
  document.getElementById("cobro-recibido").value = recibido;
  // Descuento: al corregir se muestra el que ya tenía (en Bs.)
  document.querySelector('input[name="tipoDescuento"][value="BS"]').checked = true;
  document.getElementById("descuento-valor").value = descuento > 0 ? descuento.toFixed(2) : "";
  document.getElementById("descuento-motivo").value = motivo;
  document.getElementById("bloque-descuento").open = descuento > 0;
  document.getElementById("btn-confirmar-cobro").textContent = textoBoton;
  document.getElementById("ventana-cobro").hidden = false;
  actualizarVentanaCobro();
}

// Botón "Cobrar" de una mesa o de un pedido (los datos vienen en data-* del botón)
function abrirCobro(boton) {
  const { mesa: codMesa, pedido: codPedido, titulo } = boton.dataset;
  const subtotal = Number(boton.dataset.total);
  abrirVentana({ modo: "COBRAR", codMesa, codPedido, titulo, subtotal }, "EFECTIVO", "", `Cobrar: ${titulo}`, "Cobrar");
}

// Botón "Corregir" de un cobro (HU14): método, monto recibido y descuento
function abrirCorreccion(boton) {
  const { pago: codPago, titulo, metodo, recibido, motivo } = boton.dataset;
  const subtotal = Number(boton.dataset.subtotal);
  const descuento = Number(boton.dataset.descuento) || 0;
  abrirVentana({ modo: "CORREGIR", codPago, titulo, subtotal }, metodo, recibido,
    `Corregir cobro: ${titulo}`, "Guardar corrección", descuento, motivo);
}

function cerrarVentanaCobro() {
  document.getElementById("cobro-recibido").blur(); // cierra el teclado
  document.getElementById("ventana-cobro").hidden = true;
  cobroActual = null;
}

// Recalcula descuento, total y cambio mientras se escribe
function actualizarVentanaCobro() {
  if (!cobroActual) return;
  const esEfectivo = metodoElegido() === "EFECTIVO";
  document.getElementById("bloque-efectivo").hidden = !esEfectivo;

  // Descuento y total
  const descuento = calcularDescuento();
  const error = document.getElementById("descuento-error");
  error.hidden = !descuento.error;
  error.textContent = descuento.error || "";

  const total = redondear(cobroActual.subtotal - descuento.monto);
  cobroActual.total = total;
  const textoDescuento = document.getElementById("cobro-descuento");
  textoDescuento.textContent = descuento.monto > 0 ? "- " + bs(descuento.monto) : bs(0);
  textoDescuento.classList.toggle("con-descuento", descuento.monto > 0);
  document.getElementById("cobro-total").textContent = bs(total);
  pintarBilletes(total);

  // Cambio
  const recibido = Number(document.getElementById("cobro-recibido").value) || 0;
  const cambio = redondear(recibido - total);
  const textoCambio = document.getElementById("cobro-cambio");
  textoCambio.textContent = cambio >= 0 ? bs(cambio) : "Falta " + bs(-cambio);
  textoCambio.classList.toggle("falta", cambio < 0);
}

// Botón "Cobrar" / "Guardar corrección" de la ventana
async function confirmarCobro() {
  const metodo = metodoElegido();
  const recibido = Number(document.getElementById("cobro-recibido").value) || 0;
  const descuento = calcularDescuento();

  if (descuento.error) {
    avisar(descuento.error, "error", "Descuento inválido");
    return;
  }
  if (metodo === "EFECTIVO" && recibido < cobroActual.total) {
    avisar("El monto recibido no alcanza para el total.", "error", "Monto insuficiente");
    return;
  }

  const conDescuento = descuento.monto > 0 ? ` (con descuento de ${bs(descuento.monto)})` : "";
  const esCobro = cobroActual.modo === "COBRAR";
  const pregunta = esCobro
    ? `¿Seguro de cobrar ${bs(cobroActual.total)}${conDescuento} a ${cobroActual.titulo} con ${metodo}?`
    : `¿Seguro de corregir el cobro de ${cobroActual.titulo}? Quedará en ${bs(cobroActual.total)}${conDescuento}, pagado con ${metodo}.`;
  const seguro = await confirmar(pregunta, {
    titulo: esCobro ? "Confirmar cobro" : "Confirmar corrección",
    textoSi: esCobro ? "Sí, cobrar" : "Sí, corregir",
    tipo: "info"
  });
  if (!seguro) return;

  if (esCobro) {
    await cobrar(metodo, recibido);
  } else {
    await corregir(metodo, recibido);
  }
}

// Envía el cobro y abre el ticket PDF en otra pestaña
async function cobrar(metodo, recibido) {
  // La pestaña del ticket se abre YA (en el mismo clic) para que el navegador no la bloquee
  const pestanaTicket = window.open("", "_blank");

  const data = await enviar("/cajero/cobrar", {
    codMesa: cobroActual.codMesa,
    codPedido: cobroActual.codPedido,
    metodo,
    montoRecibido: recibido,
    descuento: datosDescuento(),
    subtotalEsperado: cobroActual.subtotal // si la cuenta cambió, el servidor no cobra y avisa
  });

  if (data.success) {
    const urlTicket = `/cajero/ticket/${data.codPago}`;
    if (pestanaTicket) pestanaTicket.location.href = urlTicket;
    else window.open(urlTicket, "_blank");
    cerrarVentanaCobro();
    recargarPestanaActual();
  } else {
    pestanaTicket?.close();
    avisar(data.mensaje, "error");
    cerrarVentanaCobro();
    recargarPestanaActual(); // por si otro cajero ya la cobró o cambió algo
  }
}

// Envía la corrección de un cobro
async function corregir(metodo, recibido) {
  const data = await enviar(`/cajero/corregirCobro/${cobroActual.codPago}`, {
    metodo,
    montoRecibido: recibido,
    descuento: datosDescuento()
  });
  if (!data.success) {
    avisar(data.mensaje, "error");
    return;
  }
  cerrarVentanaCobro();
  recargarPestanaActual();
}

// POST con JSON; si no hay conexión devuelve un mensaje de error
async function enviar(url, datos) {
  try {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos)
    });
    return await respuesta.json();
  } catch (error) {
    console.error(error);
    return { success: false, mensaje: "No se pudo conectar con el servidor." };
  }
}

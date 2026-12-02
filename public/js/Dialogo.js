/* ============================================================
   DIÁLOGOS DEL SISTEMA (reemplazan a alert() y confirm() del navegador)
   Mismo diseño que views/parciales/Mensaje.ejs (estilos en Mensaje.css)

   await avisar("No hay stock suficiente", "error");
   if (await confirmar("¿Cobrar Bs. 150 de la mesa 5?")) { ... }
   notificar("Se ajustó tu pedido");   // aviso pequeño que se va solo
   ============================================================ */

const ICONOS_DIALOGO = {
  exito: '<polyline points="20 6 9 17 4 12"/>',
  error: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  aviso: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12.5"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  info: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
};

const TITULOS_DIALOGO = {
  exito: "Listo",
  error: "No se pudo completar",
  aviso: "Atención",
  info: "Aviso"
};

// Arma la ventana y espera a que el usuario toque un botón.
// botones: [{ texto, estilo: "primario" | "secundario" | "peligro", valor }]
// Devuelve una promesa con el "valor" del botón tocado.
function mostrarDialogo({ tipo = "info", titulo, texto, botones }) {
  return new Promise((resolver) => {
    const fondo = document.createElement("div");
    fondo.className = "dialogo-fondo";
    fondo.innerHTML = `
      <div class="mensaje mensaje-${tipo}" role="alertdialog">
        <div class="mensaje-icono"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS_DIALOGO[tipo] || ICONOS_DIALOGO.info}</svg></div>
        <h2 class="mensaje-titulo"></h2>
        <p class="mensaje-texto"></p>
        <div class="mensaje-acciones"></div>
      </div>`;

    // textContent: el texto nunca se interpreta como HTML
    fondo.querySelector(".mensaje-titulo").textContent = titulo || TITULOS_DIALOGO[tipo];
    fondo.querySelector(".mensaje-texto").textContent = texto || "";

    const acciones = fondo.querySelector(".mensaje-acciones");
    botones.forEach((b) => {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = `mensaje-boton mensaje-boton-${b.estilo || "primario"}`;
      boton.textContent = b.texto;
      boton.onclick = () => {
        fondo.remove();
        resolver(b.valor);
      };
      acciones.appendChild(boton);
    });

    document.body.appendChild(fondo);
    acciones.lastElementChild.focus(); // Enter = botón principal
  });
}

// Reemplaza a alert(): un mensaje con un botón "Aceptar"
function avisar(texto, tipo = "info", titulo) {
  return mostrarDialogo({ tipo, titulo, texto, botones: [{ texto: "Aceptar", valor: true }] });
}

// Reemplaza a confirm(): devuelve true (Sí) o false (Cancelar)
function confirmar(texto, { titulo = "¿Estás seguro?", textoSi = "Sí, continuar", textoNo = "Cancelar", tipo = "aviso", peligro = false } = {}) {
  return mostrarDialogo({
    tipo,
    titulo,
    texto,
    botones: [
      { texto: textoNo, estilo: "secundario", valor: false },
      { texto: textoSi, estilo: peligro ? "peligro" : "primario", valor: true }
    ]
  });
}

// Aviso pequeño arriba de la pantalla que desaparece solo a los 5 segundos
function notificar(texto) {
  let caja = document.querySelector(".notificaciones");
  if (!caja) {
    caja = document.createElement("div");
    caja.className = "notificaciones";
    document.body.appendChild(caja);
  }
  const aviso = document.createElement("div");
  aviso.className = "notificacion";
  aviso.textContent = texto;
  caja.appendChild(aviso);
  setTimeout(() => aviso.remove(), 5000);
}

// DELIVERY: resultado del WhatsApp al repartidor que devuelve el servidor al crear el pedido:
//   enviado = true  -> se mandó solo por la API
//   enlace          -> abre WhatsApp con el mensaje listo (solo falta tocar "Enviar")
async function mostrarWhatsApp(whatsapp) {
  if (!whatsapp) return;
  if (whatsapp.enviado) {
    notificar(`Los datos del pedido se enviaron por WhatsApp a ${whatsapp.repartidor}.`);
    return;
  }
  if (!whatsapp.enlace) {
    await avisar(`${whatsapp.motivo}. Avísale tú al repartidor ${whatsapp.repartidor}.`, "aviso", "No se pudo enviar el WhatsApp");
    return;
  }
  const abrir = await confirmar(
    `El pedido fue creado. Se abrirá WhatsApp con los datos del cliente y del pedido para ${whatsapp.repartidor}; solo toca "Enviar".`,
    { titulo: "Enviar datos al repartidor", textoSi: "Abrir WhatsApp", textoNo: "Más tarde", tipo: "exito" }
  );
  if (abrir) window.open(whatsapp.enlace, "_blank");
}

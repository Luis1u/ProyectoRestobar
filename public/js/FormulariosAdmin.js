/* ============================================================
   FORMULARIOS DEL ADMINISTRADOR (clientes, repartidores, delivery)
   Un solo envío para todos: valida con el navegador, manda los datos
   y muestra la respuesta del servidor dentro del panel.

   Si el servidor responde "ERROR:campo|mensaje" el mensaje se muestra
   debajo de ese campo (en <p id="error-campo">) y el formulario se queda.
   ============================================================ */
function enviarFormularioAdmin(evento, idFormulario, url) {
  evento.preventDefault();
  const formulario = document.getElementById(idFormulario);
  if (!formulario.reportValidity()) return; // campos obligatorios vacíos

  // Limpiar errores anteriores
  formulario.querySelectorAll(".cjaError").forEach((p) => (p.textContent = ""));

  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Object.fromEntries(new FormData(formulario)))
  })
    .then((respuesta) => {
      if (!respuesta.ok) throw new Error("Error en la respuesta del servidor");
      return respuesta.text();
    })
    .then((texto) => {
      if (texto.startsWith("ERROR:")) {
        const [campo, mensaje] = texto.slice(6).split("|");
        const caja = document.getElementById(`error-${campo}`);
        if (caja) caja.textContent = mensaje;
        formulario.elements[campo]?.focus();
        return;
      }
      inyectarHTML(texto); // mensaje de éxito dentro del panel
    })
    .catch((error) => {
      console.error(error);
      avisar("Revisa la conexión e inténtalo de nuevo.", "error", "No se pudo guardar");
    });
}

// Formulario de delivery: al elegir un cliente se completa su dirección guardada
// (el administrador puede cambiarla si hoy entregan en otro lugar)
function llenarDireccionCliente(select) {
  document.getElementById("direccion").value = select.selectedOptions[0].dataset.direccion || "";
}

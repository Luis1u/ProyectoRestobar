/* ============================================================
   ADMINISTRADOR: ventana para generar reportes en PDF
   Menú REPORTES -> abrirDialogoReporte("ventas") -> filtros -> PDF
   ============================================================ */

// Abre la ventana con los filtros del reporte elegido (el formulario viene del servidor)
function abrirDialogoReporte(tipo) {
  const dialogo = document.getElementById("dialogo-reporte");
  const contenido = document.getElementById("dialogo-contenido");

  fetch(`/reporte/dialogo/${tipo}`)
    .then((respuesta) => {
      if (!respuesta.ok) throw new Error("Reporte no encontrado");
      return respuesta.text();
    })
    .then((html) => {
      contenido.innerHTML = html;
      dialogo.hidden = false;
    })
    .catch((error) => {
      console.error(error);
      avisar("Inténtalo de nuevo en unos segundos.", "error", "No se pudo abrir el reporte");
    });
}

function cerrarDialogoReporte() {
  document.getElementById("dialogo-reporte").hidden = true;
  document.getElementById("dialogo-contenido").innerHTML = "";
}

// Botón "Generar PDF": arma la URL con los filtros y abre el PDF en otra pestaña
function generarReporte(evento, tipo) {
  evento.preventDefault();
  const filtros = new URLSearchParams(new FormData(evento.target));
  window.open(`/reporte/pdf/${tipo}?${filtros}`, "_blank");
  cerrarDialogoReporte();
}

// Atajos de fecha: 0 = hoy, 6 = últimos 7 días, "mes" = desde el día 1 del mes
function elegirPeriodo(periodo) {
  const hoy = new Date();
  const desde = new Date(hoy);
  if (periodo === "mes") desde.setDate(1);
  else desde.setDate(hoy.getDate() - periodo);

  const formato = (fecha) => fecha.toLocaleDateString("sv"); // "YYYY-MM-DD"
  document.querySelector('.form-reporte input[name="desde"]').value = formato(desde);
  document.querySelector('.form-reporte input[name="hasta"]').value = formato(hoy);
}

// Cerrar con la tecla Escape o tocando el fondo oscuro
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarDialogoReporte();
});
document.addEventListener("click", (e) => {
  if (e.target.id === "dialogo-reporte") cerrarDialogoReporte();
});

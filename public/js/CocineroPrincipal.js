
    let ban = false;
// Última pestaña pedida: si llega una respuesta vieja (de otra pestaña), se ignora
let urlActual = "";

    function cargarPedidos(url, btnCat) {
  urlActual = url;
      if (ban) {
        const btnActual = document.querySelector(".boton-filtro.activo");
        if (btnActual) btnActual.classList.remove("activo");
        btnCat.classList.add("activo");
      } else {
        btnCat.classList.add("activo");
        ban = true;
      }

      fetch(url, {
    headers: {
      "X-Requested-With": "XMLHttpRequest"
    }
  })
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
        `<p style="color: var(--c-peligro); text-align: center; padding: 20px;">No se pudieron cargar los pedidos.</p>`;
    });
}

    // Carga inicial
    document.addEventListener("DOMContentLoaded", () => {
      const btnInicial = document.querySelector(".boton-filtro");
      if (btnInicial) cargarPedidos('/cocinero/productos/espera', btnInicial);
    });
    async function cambiarEstado(url) {
  
      try {
        const response = await fetch(url, {
          headers: {
            "X-Requested-With": "XMLHttpRequest"
          }
        });
    
        if (!response.ok) throw new Error("Error en la respuesta");
    
        const data = await response.json(); //  Aquí ya lee correctamente el JSON que envías del backend
    
        if (data.success) {
          switch(data.tipo){
            case "LISTO":
              const btnListo = document.querySelectorAll('.boton-filtro')[2];
              cargarPedidos('/cocinero/listo/cocina', btnListo);
              break;
            case "EN_PREPARACION":
              const btnEnPreparacion = document.querySelectorAll('.boton-filtro')[1];
              cargarPedidos('/cocinero/en_preparacion/cocina', btnEnPreparacion);
              break;
              case "R_ESPERA":
                const btnEnEspera = document.querySelectorAll('.boton-filtro')[0];
                cargarPedidos('/cocinero/productos/espera', btnEnEspera);
                break;
              case "R_EN_PREPARACION":
                const btnREnPreparacion = document.querySelectorAll('.boton-filtro')[1];
                cargarPedidos('/cocinero/en_preparacion/cocina', btnREnPreparacion);
                break;
            }
          // Seleccionamos el segundo botón (EN PREPARACIÓN) y recargamos la vista automáticamente
          
        } else {
          avisar(data.message || "Ocurrió un error al procesar el pedido.", "error");
          // La pantalla estaba desactualizada (otro lo tomó, ya se entregó...): recargar la pestaña
          document.querySelector(".boton-filtro.activo")?.click();
        }
    
      } catch (error) {
        console.error("Error:", error);
        avisar("Revisa la conexión e inténtalo de nuevo.", "error", "Sin conexión");
      }
    }
import Apedpro from "../Models/apedpro.js";
import Adetped from "../Models/adetped.js";
import { fechaCorta } from "./formato.js";

// =================================================================
// AVISOS EN TIEMPO REAL A COCINA Y BAR cuando se crea, edita o cancela un pedido.
// Los usan las rutas del mesero y las del administrador (delivery).
// =================================================================

// Datos de la cabecera que muestran las tarjetas de cocina y bar
async function datosTarjetaPedido(codPedido) {
  const cab = await Apedpro.datosPedidosCocCabezera(codPedido);
  return {
    codigo: codPedido,
    mesa: cab.camlnummes, // título: "5", "PARA LLEVAR - JUAN" o "DELIVERY - JUAN"
    pedido: cab.pappcodped,
    meseroNombre: cab.capsnomper,
    meseroApellido: cab.capsapepat,
    hora: cab.capphorped,
    fecha: fechaCorta(cab.cappfecped),
    nroPersonas: cab.cappcanper
  };
}

// Manda a UNA zona ("Cocina" o "Bar") el aviso que corresponde:
//   NUEVO       -> aparece la tarjeta     (nuevoPedidoCocina / nuevoPedidoBar)
//   ACTUALIZADO -> se reemplaza la tarjeta (pedidoActualizadoCocina / ...Bar)
//   CANCELADO   -> se quita la tarjeta     (pedidoCanceladoCocina / ...Bar)
function avisarZona(io, zona, cambio, tarjeta) {
  if (cambio === "NUEVO") io.emit(`nuevoPedido${zona}`, { [`nuevoPedido${zona}`]: [tarjeta] });
  if (cambio === "ACTUALIZADO") io.emit(`pedidoActualizado${zona}`, { pedido: tarjeta });
  if (cambio === "CANCELADO") io.emit(`pedidoCancelado${zona}`, tarjeta.codigo);
}

// Avisa a cocina y bar en tiempo real lo que pasó con un pedido.
// cambioCocina / cambioBar: "NUEVO" | "ACTUALIZADO" | "CANCELADO" | null
export async function avisarCocinaYBar(io, codPedido, cambioCocina, cambioBar) {
  const base = await datosTarjetaPedido(codPedido);

  if (cambioCocina) {
    const productos = await Adetped.itemsDelPedido(codPedido);
    avisarZona(io, "Cocina", cambioCocina, { ...base, productos });
  }
  if (cambioBar) {
    const productos = await Adetped.itemsDelPedidoBar(codPedido);
    avisarZona(io, "Bar", cambioBar, { ...base, productos });
  }
}

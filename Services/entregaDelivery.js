import Apedpro from "../Models/apedpro.js";
import Adetped from "../Models/adetped.js";
import { armarMensajeDelivery, enviarWhatsApp } from "./whatsapp.js";
import { TIPO_DELIVERY } from "./formato.js";

// =================================================================
// AVISO AL REPARTIDOR DE UN PEDIDO DELIVERY
//
// Apenas el administrador crea el delivery, se le manda por WhatsApp al repartidor
// el pedido con los datos del cliente (así ya sabe a dónde ir). El mesero se lo
// entrega cuando cocina y bar lo terminan.
//
// Devuelve:
//   null                                   -> el pedido no existe o no es delivery
//   { repartidor, enviado, enlace, motivo } -> se envió (enviado = true) o se preparó el enlace
// =================================================================

export async function avisarRepartidor(idPedido) {
  const datos = await Apedpro.datosDelivery(idPedido);
  if (!datos || datos.tipo !== TIPO_DELIVERY) return null;

  // Sin celular del repartidor no se puede mandar nada
  if (!datos.celRepartidor) {
    return { repartidor: datos.repartidor, enviado: false, enlace: null, motivo: "El repartidor no tiene celular registrado" };
  }

  const productos = await Adetped.itemsDeVariosPedidos([idPedido]);
  const mensaje = armarMensajeDelivery({
    codigo: idPedido,
    repartidor: datos.repartidor,
    cliente: datos.cliente,
    telCliente: datos.telCliente,
    direccion: datos.direccion,
    productos,
    total: datos.total,
    mesero: datos.mesero
  });

  const resultado = await enviarWhatsApp(datos.celRepartidor, mensaje);
  return { repartidor: datos.repartidor, ...resultado };
}

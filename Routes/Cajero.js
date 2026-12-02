import { Router } from "express";

import Apagped from "../Models/apagped.js";
import Adetped from "../Models/adetped.js";
import { cobrarMesaTransaccional, calcularPago, calcularDescuento } from "../Services/cobrarMesa.js";
import { enviarTicketPDF } from "../Services/ticketPDF.js";
import { estadoSeccion } from "../Services/formato.js";

const router = Router();

// true si a esa parte no le falta nada (no existe, cancelada o entregada)
function parteTerminada(estado) {
  return estado === null || estado === "CANCELADO" || estado === "ENTREGADO";
}

// Redondea a centavos (evita 0.1 + 0.2 = 0.30000000000000004)
function redondear(numero) {
  return Math.round(Number(numero) * 100) / 100;
}

// =================================================================
// PANTALLA PRINCIPAL (las pestañas se cargan por fetch, como en cocina)
// =================================================================
router.get("/principal", (req, res) => {
  res.render("CajeroPrincipal", { cajero: req.session.usuario });
});

// =================================================================
// POR COBRAR (HU11): una tarjeta por MESA con todos sus pedidos sin cobrar
// =================================================================
router.get("/porCobrar", async (req, res) => {
  const pedidos = await Apagped.pedidosPorCobrar();
  const items = await Adetped.itemsDeVariosPedidos(pedidos.map((p) => p.pappcodped));

  // Agrupar los pedidos por mesa
  const mesas = [];
  for (const p of pedidos) {
    // Pedidos de mesa: una tarjeta por MESA (juntos). Para llevar / delivery: una tarjeta por PEDIDO.
    const esDeMesa = p.tipo === "LOCAL";
    const clave = esDeMesa ? p.fappcodmes : p.pappcodped;
    let mesa = mesas.find((m) => m.clave === clave);
    if (!mesa) {
      mesa = {
        clave,
        tipo: p.tipo, // LOCAL, LLEVAR o DELIVERY
        codMesa: p.fappcodmes,
        codPedido: esDeMesa ? "" : p.pappcodped, // solo se manda al cobrar pedidos sin mesa
        numero: p.camlnummes, // "5", "PARA LLEVAR - JUAN" o "DELIVERY - JUAN"
        personas: 0,
        cliente: p.cliente, telefono: p.telefono, nit: p.nit,
        repartidor: p.repartidor, direccion: p.direccion,
        desde: p.capphorped, // hora del primer pedido
        meseros: [], pedidos: [], productos: [], total: 0
      };
      mesas.push(mesa);
    }

    const pedido = {
      codigo: p.pappcodped,
      hora: p.capphorped,
      cocina: estadoSeccion(p.cappactcoc, p.cappestcoc),
      bar: estadoSeccion(p.cappactbar, p.cappestbar)
    };
    mesa.pedidos.push(pedido);
    mesa.personas = Math.max(mesa.personas, Number(p.cappcanper) || 0);
    if (p.mesero && !mesa.meseros.includes(p.mesero)) mesa.meseros.push(p.mesero);

    // Si el mismo producto se pidió en varios pedidos de la mesa, sale en UNA línea (como en el ticket)
    for (const item of items.filter((i) => i.fadpcodped === p.pappcodped)) {
      const cantidad = Number(item.cadpcandet);
      const subtotal = cantidad * Number(item.capdpreven);
      const linea = mesa.productos.find((x) => x.nombre === item.capdnompro && x.precio === Number(item.capdpreven));
      if (linea) {
        linea.cantidad += cantidad;
        linea.subtotal += subtotal;
      } else {
        mesa.productos.push({ cantidad, nombre: item.capdnompro, precio: Number(item.capdpreven), subtotal });
      }
      mesa.total = redondear(mesa.total + subtotal);
    }
  }

  // Se puede cobrar solo si en TODOS los pedidos de la mesa todo fue entregado
  mesas.forEach((mesa) => {
    mesa.listaParaCobrar = mesa.pedidos.every((p) => parteTerminada(p.cocina) && parteTerminada(p.bar));
    mesa.unidades = mesa.productos.reduce((suma, p) => suma + p.cantidad, 0);
  });

  // Primero las que ya se pueden cobrar (son las que el cajero tiene que atender)
  mesas.sort((a, b) => b.listaParaCobrar - a.listaParaCobrar);

  // Encabezado de la pestaña
  const resumen = {
    cuentas: mesas.length,
    listas: mesas.filter((m) => m.listaParaCobrar).length,
    total: redondear(mesas.reduce((suma, m) => suma + m.total, 0)),
    totalListas: redondear(mesas.filter((m) => m.listaParaCobrar).reduce((suma, m) => suma + m.total, 0))
  };

  res.render("CajeroPorCobrar", { mesas, resumen });
});

// =================================================================
// COBRAR (HU12) - con descuento opcional
// =================================================================
router.post("/cobrar", async (req, res) => {
  const io = req.app.get("io");
  const { codMesa, codPedido, metodo, montoRecibido, descuento, subtotalEsperado } = req.body;

  const resultado = await cobrarMesaTransaccional({
    codMesa,
    codPedido,
    metodo,
    montoRecibido,
    descuento, // { tipo: "BS" | "PORCENTAJE", valor, motivo }
    subtotalEsperado, // la cuenta que el cajero vio en pantalla
    codCajero: req.session.usuario.codigo
  });

  if (!resultado.success) {
    return res.json(resultado);
  }

  // Tiempo real: la mesa queda LIBRE para los meseros y las demás cajas se actualizan
  if (resultado.mesaLiberada) io.emit("estadoMesaCambiado", { codMesa, nuevoEstado: "LIBRE" });
  io.emit("mesaCobrada", { codMesa, codPago: resultado.codPago });

  return res.json(resultado);
});

// Ticket en PDF (al cobrar se abre solo; en "Cobrados hoy" se puede reimprimir)
router.get("/ticket/:codPago", async (req, res) => {
  const ticket = await Apagped.datosTicket(req.params.codPago);
  if (!ticket) {
    return res.status(404).send("Cobro no encontrado");
  }
  enviarTicketPDF(ticket, res);
});

// =================================================================
// COBRADOS HOY (HU13) y CORREGIR UN COBRO (HU14)
// =================================================================
router.get("/cobrados", async (req, res) => {
  const cobros = await Apagped.cobrosDeHoy();

  // CUADRE DE CAJA:
  //   consumido (subtotal) - descuentos = cobrado
  //   cobrado = efectivo + QR + tarjeta
  const caja = {
    cobros: cobros.length,
    subtotal: 0,
    descuentos: 0,
    conDescuento: 0,
    total: 0,
    recibidoEfectivo: 0,
    cambioEntregado: 0,
    metodos: {
      EFECTIVO: { cobros: 0, total: 0 },
      QR: { cobros: 0, total: 0 },
      TARJETA: { cobros: 0, total: 0 }
    }
  };
  for (const c of cobros) {
    caja.subtotal += Number(c.capgsubtot);
    caja.descuentos += Number(c.capgdescue);
    caja.total += Number(c.capgmontot);
    if (Number(c.capgdescue) > 0) caja.conDescuento++;
    const metodo = (caja.metodos[c.capgmetpag] ??= { cobros: 0, total: 0 });
    metodo.cobros++;
    metodo.total += Number(c.capgmontot);
    if (c.capgmetpag === "EFECTIVO") {
      caja.recibidoEfectivo += Number(c.capgmonrec);
      caja.cambioEntregado += Number(c.capgcambio);
    }
  }
  for (const clave of ["subtotal", "descuentos", "total", "recibidoEfectivo", "cambioEntregado"]) {
    caja[clave] = redondear(caja[clave]);
  }

  res.render("CajeroCobrados", { cobros, caja });
});

// Corrige el método de pago, el monto recibido y el descuento.
// Lo consumido (subtotal) no cambia: total = subtotal - descuento.
router.post("/corregirCobro/:codPago", async (req, res) => {
  const io = req.app.get("io");
  const codPago = req.params.codPago;
  const { metodo, montoRecibido, descuento } = req.body;

  const subtotal = await Apagped.subtotalDelCobro(codPago);
  if (subtotal === null) {
    return res.json({ success: false, mensaje: "Cobro no encontrado" });
  }

  const desc = calcularDescuento(subtotal, descuento);
  if (!desc.ok) {
    return res.json({ success: false, mensaje: desc.mensaje });
  }
  const total = redondear(subtotal - desc.monto);

  const pago = calcularPago(metodo, total, montoRecibido);
  if (!pago.ok) {
    return res.json({ success: false, mensaje: pago.mensaje });
  }

  const corregido = await Apagped.corregir(codPago, {
    metodo,
    recibido: pago.recibido,
    cambio: pago.cambio,
    descuento: desc.monto,
    motivo: desc.motivo,
    total
  });
  if (!corregido) {
    return res.json({ success: false, mensaje: "No se pudo corregir el cobro" });
  }

  io.emit("cobroCorregido", { codPago }); // las demás cajas y el administrador se actualizan
  return res.json({ success: true, total, cambio: pago.cambio });
});

export default router;

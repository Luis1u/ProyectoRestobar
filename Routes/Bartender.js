import { Router } from "express";

import Aproduc from "../Models/aproduc.js";
import Apedpro from "../Models/apedpro.js";
import Adetped from "../Models/adetped.js";
import apedpro from "../Models/apedpro.js";
const router = Router();

router.get("/principal", async (req, res) => {
  const datosBartender = {
    nombre: req.session.usuario.nombre,
    codigo: req.session.usuario.codigo,
    apellidoPaterno: req.session.usuario.apellidoPaterno
  };
  res.render("BarPrincipal", { bartender: datosBartender });
});
router.get("/espera/bar", async (req, res) => {
  const pedidos = await Apedpro.pedidosBarEnEspera();

  let TodosPedidos = [];

  for (const pedido of pedidos) {
    const resCabezera = await Apedpro.datosPedidosBarCabezera(
      pedido.pappcodped
    );

    const productos = await Adetped.itemsDelPedidoBar(pedido.pappcodped);

    const fecha = new Date(resCabezera.cappfecped).toLocaleDateString("es-BO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC"
    });

    TodosPedidos.push({
      codigo: pedido.pappcodped,
      mesa: resCabezera.camlnummes,
      pedido: resCabezera.pappcodped,
      meseroNombre: resCabezera.capsnomper,
      meseroApellido: resCabezera.capsapepat,
      hora: resCabezera.capphorped,
      productos: productos,
      fecha: fecha,
      nroPersonas: resCabezera.cappcanper
    });
  }

  res.render("PedidosEsperaBar", { TodosPedidos: TodosPedidos });
});
// Avisa a todas las pantallas (otros bartenders, meseros) que un pedido de
// BAR cambió de estado. Así se actualizan solas sin recargar.
function avisarCambioEstado(req, idPedido, estado) {
  req.app.get("io").emit("estadoPedidoCambiado", { idPedido, zona: "BAR", estado });
}

router.get("/estadoAPreparacion/:idPedido", async (req, res) => {
  const idBartender = req.session.usuario.codigo;
  const idPedido = req.params.idPedido;
  const resultado = await apedpro.actualizarAPreparacionBar(
    idPedido,
    idBartender
  );
  if (resultado) {
    avisarCambioEstado(req, idPedido, "EN_PREPARACION");
    return res.json({ success: true, tipo: "EN_PREPARACION" });
  } else {
    return res.json({ success: false, message: "No se pudo actualizar (otro bartender lo tomó o el mesero lo cambió)" });
  }
});
router.get("/volverAEspera/:idPedido", async (req, res) => {
  const idPedido = req.params.idPedido;
  const resultado = await apedpro.volverAEsperaBar(idPedido);
  if (resultado) {
    avisarCambioEstado(req, idPedido, "ESPERA");
    return res.json({ success: true, tipo: "R_ESPERA" });
  } else {
    return res.json({ success: false, message: "No se pudo actualizar" });
  }
});
router.get("/volverAPreparacion/:idPedido", async (req, res) => {
  const io = req.app.get("io");

  const idPedido = req.params.idPedido;
  const resultado = await apedpro.volverAPreparacionBar(idPedido);
  if (resultado) {
    avisarCambioEstado(req, idPedido, "EN_PREPARACION");
    const mesero = await apedpro.meseroHizoPedido(idPedido);
    io.emit("restarPedidoListo", { idPedido: idPedido, idMesero: mesero?.fappcodusu });
    io.emit('eliminarPedidoListo',{idPedido: idPedido, zona:'BAR'});
    return res.json({ success: true, tipo: "R_EN_PREPARACION" });
    

  } else {
    return res.json({ success: false, message: "No se pudo volver a preparación: el pedido ya fue ENTREGADO o cambió de estado" });
  }
});
router.get("/estadoPrepAListo/:idPedido", async (req, res) => {
  const io = req.app.get("io");
  const idPedido = req.params.idPedido;
  const resultado = await apedpro.actualizarAListoBar(idPedido);

  // Si no cambió (doble clic, ya estaba listo...) no hace falta consultar nada más
  if (!resultado) {
    return res.json({ success: false, message: "No se pudo actualizar a listo el pedido" });
  }
  avisarCambioEstado(req, idPedido, "LISTO");

  const meseroHizoPedido = await apedpro.meseroHizoPedido(idPedido);

  const cab = await Apedpro.datosPedidosBarCabezera(idPedido);

  const fecha = new Date(cab.cappfecped).toLocaleDateString("es-BO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC"
  });

  const base = {
    codigo: idPedido,
    mesa: cab.camlnummes,
    pedido: cab.pappcodped,
    bartenderNombre: req.session.usuario.nombre,
    bartenderApellido: req.session.usuario.apellidoPaterno,
    hora: cab.capphorped,
    fecha: fecha,
    nroPersonas: cab.cappcanper,
    repartidor: cab.repartidor // solo en pedidos delivery
  };

  const productosBebida = await Adetped.itemsDelPedidoBar(idPedido);

  io.emit("pedidoListo", {
    tipo: "BAR",
    idMesero: meseroHizoPedido?.fappcodusu
  });

  io.emit("pedidoListoVisual", {
    zona: "BAR",
    idMesero: meseroHizoPedido?.fappcodusu,
    listoPedidoCocina: [{ ...base, productos: productosBebida }]
  });

  return res.json({ success: true, tipo: "LISTO" });
});
router.get("/en_preparacion/bar", async (req, res) => {
  const pedidos = await Apedpro.pedidosBarEnPreparacion();

  let TodosPedidos = [];

  for (const pedido of pedidos) {
    const resCabezera = await Apedpro.datosPedidosBarCabezera(
      pedido.pappcodped
    );

    const productos = await Adetped.itemsDelPedidoBar(pedido.pappcodped);

    const fecha = new Date(resCabezera.cappfecped).toLocaleDateString("es-BO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC"
    });

    TodosPedidos.push({
      codigo: pedido.pappcodped,
      mesa: resCabezera.camlnummes,
      pedido: resCabezera.pappcodped,
      meseroNombre: resCabezera.capsnomper,
      meseroApellido: resCabezera.capsapepat,
      hora: resCabezera.capphorped,
      productos: productos,
      fecha: fecha,
      nroPersonas: resCabezera.cappcanper
    });
  }

  res.render("PedidosEnPreparacionBar", { PedidosPreparacion: TodosPedidos });
});
router.get("/listo/bar", async (req, res) => {
  const pedidos = await Apedpro.pedidosBarListo();

  let TodosPedidos = [];

  for (const pedido of pedidos) {
    const resCabezera = await Apedpro.datosPedidosBarCabezera(
      pedido.pappcodped
    );

    const productos = await Adetped.itemsDelPedidoBar(pedido.pappcodped);

    const fecha = new Date(resCabezera.cappfecped).toLocaleDateString("es-BO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC"
    });

    TodosPedidos.push({
      codigo: pedido.pappcodped,
      mesa: resCabezera.camlnummes,
      pedido: resCabezera.pappcodped,
      meseroNombre: resCabezera.capsnomper,
      meseroApellido: resCabezera.capsapepat,
      hora: resCabezera.capphorped,
      productos: productos,
      fecha: fecha,
      nroPersonas: resCabezera.cappcanper,
      estado: pedido.estado // LISTO o ENTREGADO
    });
  }

  res.render("PedidosListosBar", { PedidosListos: TodosPedidos });
});

export default router;

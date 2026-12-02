import { Router } from "express";
import Aproduc from "../Models/aproduc.js";
import Apedpro from "../Models/apedpro.js";
import Adetped from "../Models/adetped.js";
import apedpro from "../Models/apedpro.js";
const router = Router();

router.get("/principal", async (req, res) => {
  const datosCocinero = {
    nombre: req.session.usuario.nombre,
    codigo: req.session.usuario.codigo,
    apellidoPaterno: req.session.usuario.apellidoPaterno
  };
  res.render("CocineroPrincipal", { cocinero: datosCocinero });
});
router.get("/productos/espera", async (req, res) => {
  const pedidos = await Apedpro.pedidosCocinaEnEspera();

  let TodosPedidos = [];

  for (const pedido of pedidos) {
    const resCabezera = await Apedpro.datosPedidosCocCabezera(
      pedido.pappcodped
    );

    const productos = await Adetped.itemsDelPedido(pedido.pappcodped);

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
  res.render("PedidosEspera", { TodosPedidos: TodosPedidos });
});
// Avisa a todas las pantallas (otros cocineros, meseros) que un pedido de
// COCINA cambió de estado. Así se actualizan solas sin recargar.
function avisarCambioEstado(req, idPedido, estado) {
  req.app.get("io").emit("estadoPedidoCambiado", { idPedido, zona: "COCINA", estado });
}

router.get("/estadoAPreparacion/:idPedido", async (req, res) => {
  const idCocinero = req.session.usuario.codigo;
  const idPedido = req.params.idPedido;
  const resultado = await apedpro.actualizarAPreparacionCocina(
    idPedido,
    idCocinero
  );
  if (resultado) {
    avisarCambioEstado(req, idPedido, "EN_PREPARACION");
    return res.json({ success: true, tipo: "EN_PREPARACION" });
  } else {
    return res.json({ success: false, message: "No se pudo actualizar (otro cocinero lo tomó o el mesero lo cambió)" });
  }
});
router.get("/volverAEspera/:idPedido", async (req, res) => {
  const idPedido = req.params.idPedido;
  const resultado = await apedpro.volverAEsperaCocina(idPedido);
  if (resultado) {
    avisarCambioEstado(req, idPedido, "ESPERA");
    return res.json({ success: true, tipo: "R_ESPERA" });
  } else {
    return res.json({
      success: false,
      message: "No se pudo volver a espera el pedido en la parte de cocina"
    });
  }
});
router.get("/volverAPreparacion/:idPedido", async (req, res) => {
  const io = req.app.get("io");

  const idPedido = req.params.idPedido;
  const resultado = await apedpro.volverAPreparacionCocina(idPedido);
  if (resultado) {
    avisarCambioEstado(req, idPedido, "EN_PREPARACION");
    const mesero = await apedpro.meseroHizoPedido(idPedido);
    io.emit("restarPedidoListo", { idPedido: idPedido, idMesero: mesero?.fappcodusu });
    //enviar un evento con el id de pedido para que se elimine del la vista del mesero que realizo el pedido
    io.emit('eliminarPedidoListo',{idPedido: idPedido, zona:'COCINA'});

    return res.json({ success: true, tipo: "R_EN_PREPARACION" });
  } else {
    return res.json({
      success: false,
      message: "No se pudo volver a preparación: el pedido ya fue ENTREGADO o cambió de estado"
    });
  }
});

router.get("/estadoPrepAListo/:idPedido", async (req, res) => {
  const io = req.app.get("io");
  const idPedido = req.params.idPedido;
  const resultado = await apedpro.actualizarAListoCocina(idPedido);

  // Si no cambió (doble clic, ya estaba listo...) no hace falta consultar nada más
  if (!resultado) {
    return res.json({ success: false, message: "No se pudo actualizar" });
  }
  avisarCambioEstado(req, idPedido, "LISTO");

  const meseroHizoPedido = await apedpro.meseroHizoPedido(idPedido);

  //EL nuevo pedido listo, para que se envie mediante websokcet para mesero
  const cab = await Apedpro.datosPedidosCocCabezera(idPedido);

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
    cocineroNombre: req.session.usuario.nombre,
    cocineroApellido: req.session.usuario.apellidoPaterno,
    hora: cab.capphorped,
    fecha: fecha,
    nroPersonas: cab.cappcanper,
    repartidor: cab.repartidor // solo en pedidos delivery
  };
  const productosCocina = await Adetped.itemsDelPedido(idPedido);


  io.emit("pedidoListo", {
    tipo: "COCINA",
    zona: "COCINA",
    idMesero: meseroHizoPedido?.fappcodusu
  });

  io.emit("pedidoListoVisual", {
    zona: "COCINA",
    idMesero: meseroHizoPedido?.fappcodusu,
    listoPedidoCocina: [{ ...base, productos: productosCocina }]
  });

  return res.json({ success: true, tipo: "LISTO" });
});
router.get("/en_preparacion/cocina", async (req, res) => {
  const pedidos = await Apedpro.pedidosCocinaEnPreparacion();

  let TodosPedidos = [];

  for (const pedido of pedidos) {
    const resCabezera = await Apedpro.datosPedidosCocCabezera(
      pedido.pappcodped
    );

    const productos = await Adetped.itemsDelPedido(pedido.pappcodped);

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

  res.render("PedidosEnPreparacionCoc", { PedidosPreparacion: TodosPedidos });
});
router.get("/listo/cocina", async (req, res) => {
  const pedidos = await Apedpro.pedidosCocinaListo();

  let TodosPedidos = [];

  for (const pedido of pedidos) {
    const resCabezera = await Apedpro.datosPedidosCocCabezera(
      pedido.pappcodped
    );

    const productos = await Adetped.itemsDelPedido(pedido.pappcodped);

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

  res.render("PedidosListosCocina", { PedidosListos: TodosPedidos });
});

export default router;

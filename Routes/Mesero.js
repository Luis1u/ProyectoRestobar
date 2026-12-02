import { Router } from "express";

import Amesloc from "../Models/amesloc.js";
import Acatpro from "../Models/acatpro.js";
import Aproduc from "../Models/aproduc.js";
import Apedpro from "../Models/apedpro.js";
import Adetped from "../Models/adetped.js";
import { guardarPedidoTransaccional } from "../Services/guardarPedido.js";
import { editarPedidoTransaccional, seccionEditable } from "../Services/editarPedido.js";
import { cancelarPedidoTransaccional } from "../Services/cancelarPedidoMesero.js";
import { hoy, fechaCorta, estadoSeccion, leerDatosMesa, TIPO_LLEVAR, TIPO_DELIVERY, MESA_PARA_LLEVAR } from "../Services/formato.js";
import { avisarCocinaYBar } from "../Services/avisosPedido.js";
import Aclient from "../Models/aclient.js";

const router = Router();

// =================================================================
// FUNCIONES DE APOYO
// =================================================================

// Convierte los items de la BD al formato del carrito del navegador.
// Si un producto aparece en varias filas, se junta en una sola.
function itemsACarrito(items) {
  const carrito = [];
  for (const item of items) {
    const cantidad = Number(item.cadpcandet);
    const existente = carrito.find((p) => p.codigo === item.papdcodpro);

    if (existente) {
      existente.cantidadCompra += cantidad;
      existente.reservado += cantidad;
      existente.stock += cantidad;
      existente.subtotal = existente.cantidadCompra * existente.precio;
      if (item.cadpnotdet) existente.nota = [existente.nota, item.cadpnotdet].filter(Boolean).join(", ");
      continue;
    }

    const precio = Number(item.capdpreven);
    carrito.push({
      codigo: item.papdcodpro,
      nombre: item.capdnompro,
      precio: precio,
      cantidadCompra: cantidad,
      subtotal: cantidad * precio,
      nota: item.cadpnotdet || "",
      reservado: cantidad, // lo que este pedido ya tiene apartado del stock
      stock: Number(item.capdstopro) + cantidad // máximo = stock libre + lo reservado
    });
  }
  return carrito;
}

// =================================================================
// PANTALLA PRINCIPAL Y NUEVO PEDIDO
// =================================================================

router.get("/principal", async (req, res) => {
  const cantidadListos = await Apedpro.cantPedidosListos(req.session.usuario.codigo);
  res.render("MeseroPrincipal", { usuario: req.session.usuario, cantidadListos: cantidadListos });
});

router.get("/nuevoPedido", async (req, res) => {
  const mesas = new Amesloc();
  const ListaMesas = await mesas.listaActiva();
  res.render("MeseroNuevoPedido", { mesas: ListaMesas });
});

// PARA LLEVAR: el mesero elige un cliente ya registrado por el administrador
router.get("/paraLlevar", async (req, res) => {
  res.render("MeseroParaLlevar", { clientes: await new Aclient().listaActiva() });
});

// Con el cliente elegido se abre la pantalla de productos (igual que un pedido de mesa)
router.get("/paraLlevar/:codCliente", async (req, res) => {
  const cliente = new Aclient();
  cliente.pacecodcli = req.params.codCliente;
  if (!(await cliente.obtenerDatos()) || !cliente.caceestcli) {
    return res.redirect("/mesero/paraLlevar");
  }

  res.render("MeseroSeleccionProductos", {
    categorias: await new Acatpro().listaActiva(),
    datosMesa: { tipo: TIPO_LLEVAR, codCliente: cliente.pacecodcli, codMesa: MESA_PARA_LLEVAR, nroPersonas: 0 },
    modo: "LLEVAR",
    aviso: `Pedido para llevar. Cliente: ${cliente.cacerazsoc} · Celular: ${cliente.cacetelcli}`
  });
});

router.get("/nroPersonas/:mesa", async (req, res) => {
  const mesa = new Amesloc();
  mesa.pamlcodmes = req.params.mesa;
  await mesa.obtenerDatos();
  res.render("FRMCantidadPersonas", { mesa: mesa });
});

router.post("/guardarNroPersonas", async (req, res) => {
  const { cantidadPersonas, pamlcodmes } = req.body;

  const categorias = await new Acatpro().listaActiva();

  res.render("MeseroSeleccionProductos", {
    categorias: categorias,
    datosMesa: { nroPersonas: cantidadPersonas, codMesa: pamlcodmes },
    modo: "NUEVO"
  });
});

router.get("/obtenerProductos/:idCat", async (req, res) => {
  const producto = new Aproduc();
  const productos = await producto.listaProCat(req.params.idCat);
  res.render("ListaProductosPorCat", { productos: productos });
});

// Guarda un pedido NUEVO (o uno "agregado" a una mesa que ya es del mesero)
router.post("/guardar/pedido", async (req, res) => {
  const io = req.app.get("io");
  const datos = leerDatosMesa(req.body.datosMesa);
  // El DELIVERY solo lo puede crear el administrador
  if (!datos || datos.tipo === TIPO_DELIVERY) {
    return res.json({ success: false, tipo: "DATOS_INVALIDOS", mensaje: "Datos del pedido inválidos" });
  }

  // Todo lo crítico (mesa, stock, pedido, detalle) ocurre en UNA transacción
  const resultado = await guardarPedidoTransaccional({
    productos: req.body.productos,
    datosMesa: datos,
    codUsuario: req.session.usuario.codigo
  });

  if (!resultado.success) {
    return res.json(resultado);
  }

  // A partir de aquí el pedido ya está confirmado (COMMIT hecho).
  // Si algo falla al emitir sockets, el pedido NO se pierde.
  try {
    io.emit("stockActualizado", { productos: resultado.stockActualizado, tipo: "DISMINUIR" });

    // Solo un pedido de MESA ocupa una mesa (y si es agregado, ya estaba ocupada)
    if (datos.tipo !== TIPO_LLEVAR && !datos.agregar) {
      io.emit("estadoMesaCambiado", { codMesa: datos.codMesa, nuevoEstado: "OCUPADO" });
    }

    await avisarCocinaYBar(
      io,
      resultado.codPedido,
      resultado.hayComida ? "NUEVO" : null,
      resultado.hayBebida ? "NUEVO" : null
    );
  } catch (error) {
    console.error("Pedido guardado, pero falló el envío por socket:", error);
  }

  return res.json({
    success: true,
    mensaje: "Pedido guardado con éxito",
    url: "/mesero/mensaje/pedidoExito"
  });
});

// Botón del mensaje para volver al menú del mesero
const BOTON_INICIO = [{ texto: "Volver al inicio", href: "/mesero/principal", estilo: "primario" }];

router.get("/mensaje/pedidoExito", (req, res) => {
  if (req.query.tipo === "editado") {
    return res.render("MensajePagina", {
      tipo: "exito",
      titulo: "Pedido modificado",
      texto: "Los cambios se guardaron y cocina y bar ya ven el pedido actualizado.",
      botones: BOTON_INICIO
    });
  }
  res.render("MensajePagina", {
    tipo: "exito",
    titulo: "Pedido enviado",
    texto: "El pedido se registró y ya aparece en cocina y bar.",
    botones: BOTON_INICIO
  });
});

// =================================================================
// EDITAR O AGREGAR A UN PEDIDO (HU02 / HU04)
// =================================================================

// Lista de mesas OCUPADAS del mesero
router.get("/editarOAgregarPedido", async (req, res) => {
  const ListaMesas = await Amesloc.misMesas(req.session.usuario.codigo);
  res.render("MeseroEditarOAgregarPed", { mesas: ListaMesas });
});

// Abre el pedido de una mesa para editarlo.
// Solo se cargan los productos de la parte (comida/bebida) que sigue en ESPERA.
router.get("/editarOAgregarPedido/:codMesa", async (req, res) => {
  const codMesa = req.params.codMesa;
  const pedido = await Apedpro.datosPedido(codMesa, req.session.usuario.codigo);

  // La mesa ya no tiene un pedido activo de este mesero
  if (!pedido) {
    return res.redirect("/mesero/editarOAgregarPedido");
  }

  const comidaEditable = seccionEditable(pedido.cappactcoc, pedido.cappestcoc);
  const bebidaEditable = seccionEditable(pedido.cappactbar, pedido.cappestbar);

  // Cocina y bar ya tomaron todo: se hace un pedido NUEVO en la misma mesa
  if (!comidaEditable && !bebidaEditable) {
    return res.redirect(`/mesero/agregarPedido/${codMesa}`);
  }

  // Productos actuales de las partes editables (el carrito empieza con ellos)
  let items = [];
  if (comidaEditable) items = items.concat(await Adetped.itemsDelPedido(pedido.pappcodped));
  if (bebidaEditable) items = items.concat(await Adetped.itemsDelPedidoBar(pedido.pappcodped));

  // Solo se muestran las categorías del tipo que se puede editar
  const tiposEditables = [];
  if (comidaEditable) tiposEditables.push("COMIDA");
  if (bebidaEditable) tiposEditables.push("BEBIDA");
  const categorias = (await new Acatpro().listaActiva()).filter((cat) =>
    tiposEditables.includes(cat.cacptipcat)
  );

  let aviso = "";
  if (!comidaEditable) aviso = "La cocina ya está preparando la comida: aquí solo puedes cambiar las bebidas.";
  if (!bebidaEditable) aviso = "El bar ya está preparando las bebidas: aquí solo puedes cambiar la comida.";

  res.render("MeseroSeleccionProductos", {
    categorias: categorias,
    datosMesa: { nroPersonas: pedido.cappcanper, codMesa: codMesa, idPedido: pedido.pappcodped },
    carritoInicial: itemsACarrito(items),
    modo: "EDITAR",
    aviso: aviso
  });
});

// Pedido NUEVO para una mesa que ya está ocupada por este mesero
// (se usa cuando cocina/bar ya tomaron lo anterior)
router.get("/agregarPedido/:codMesa", async (req, res) => {
  const codMesa = req.params.codMesa;
  const pedido = await Apedpro.datosPedido(codMesa, req.session.usuario.codigo);
  if (!pedido) {
    return res.redirect("/mesero/editarOAgregarPedido");
  }

  const categorias = await new Acatpro().listaActiva();

  res.render("MeseroSeleccionProductos", {
    categorias: categorias,
    datosMesa: { nroPersonas: pedido.cappcanper, codMesa: codMesa, agregar: true },
    modo: "AGREGAR",
    aviso: "Esto se enviará como un pedido NUEVO para la misma mesa."
  });
});

// Guarda los cambios de un pedido existente
router.post("/editar/pedido", async (req, res) => {
  const io = req.app.get("io");
  const datos = leerDatosMesa(req.body.datosMesa);
  if (!datos || !datos.idPedido) {
    return res.json({ success: false, tipo: "DATOS_INVALIDOS", mensaje: "Datos del pedido inválidos" });
  }

  const resultado = await editarPedidoTransaccional({
    idPedido: datos.idPedido,
    productos: req.body.productos,
    nroPersonas: datos.nroPersonas,
    codUsuario: req.session.usuario.codigo
  });

  if (!resultado.success) {
    return res.json(resultado);
  }

  // Cambios confirmados: avisar a todos en tiempo real
  try {
    io.emit("stockActualizado", { productos: resultado.stockActualizado });
    await avisarCocinaYBar(io, resultado.codPedido, resultado.cambioCocina, resultado.cambioBar);
  } catch (error) {
    console.error("Pedido editado, pero falló el envío por socket:", error);
  }

  return res.json({
    success: true,
    mensaje: "Pedido modificado con éxito",
    url: "/mesero/mensaje/pedidoExito?tipo=editado"
  });
});

// =================================================================
// CANCELAR PEDIDO (HU03)
// =================================================================

router.get("/cancelarPedido", async (req, res) => {
  const idMesero = req.session.usuario.codigo;
  const pedidos = await Apedpro.pedidoConMesaParaCancelar(idMesero);
  res.render("PedidosCancelarMesero", { pedidos: pedidos });
});

// codMesa e indicador llegan en la URL pero ya no se usan: se leen de la BD
router.get("/pedidos/cancelar/:idPedido/:codMesa/:tipo/:indicador", async (req, res) => {
  const io = req.app.get("io");

  const idPedido = req.params.idPedido;
  const tipo = req.params.tipo;
  const codMesero = req.session.usuario.codigo; // el mesero sale de la sesión

  const resultado = await cancelarPedidoTransaccional(idPedido, tipo, codMesero);

  // Si falló, SIEMPRE respondemos algo para que la pantalla no se quede cargando
  if (!resultado.success) {
    return res.status(409).render("MensajePagina", {
      tipo: "error",
      titulo: "No se pudo cancelar",
      texto: resultado.mensaje,
      botones: [{ texto: "Volver a cancelaciones", href: "/mesero/cancelarPedido", estilo: "primario" }]
    });
  }

  // 1. Avisar el nuevo stock a todos los meseros
  io.emit("stockActualizado", { productos: resultado.stockActualizado });

  // 2. Avisar que la mesa está libre SOLO si de verdad se liberó
  if (resultado.mesaLibre) {
    io.emit("estadoMesaCambiado", { codMesa: resultado.mesa, nuevoEstado: "LIBRE" });
  }

  // 3. Quitar el pedido de la pantalla de cocina y/o bar
  if (tipo === "comida" || tipo === "ambos") {
    io.emit("pedidoCanceladoCocina", idPedido);
  }
  if (tipo === "bebida" || tipo === "ambos") {
    io.emit("pedidoCanceladoBar", idPedido);
  }

  res.render("MensajePagina", {
    tipo: "exito",
    titulo: "Pedido cancelado",
    texto: "Se devolvió el stock y cocina/bar ya no ven lo cancelado.",
    botones: BOTON_INICIO
  });
});

// =================================================================
// PEDIDOS LISTOS (HU06)
// =================================================================

router.get("/pedidosListos", async (req, res) => {
  const idMesero = req.session.usuario.codigo;
  const TodosPedidos = [];

  // Cocina: la cabecera trae el nombre del COCINERO que lo preparó
  const pedidosCocina = await Apedpro.pedidosCocinaListoMes(idMesero);
  for (const pedido of pedidosCocina) {
    const cab = await Apedpro.datosPedidosCocCabezeraMes(pedido.pappcodped);
    TodosPedidos.push({
      codigo: pedido.pappcodped,
      mesa: cab.camlnummes,
      pedido: cab.pappcodped,
      meseroNombre: cab.capsnomper,
      meseroApellido: cab.capsapepat,
      hora: cab.capphorped,
      productos: await Adetped.itemsDelPedido(pedido.pappcodped),
      fecha: fechaCorta(cab.cappfecped),
      nroPersonas: cab.cappcanper,
      estado: pedido.estado, // LISTO o ENTREGADO
      repartidor: cab.repartidor, // solo en pedidos delivery
      zona: "COCINA"
    });
  }

  // Bar: la cabecera trae el nombre del BARTENDER que lo preparó
  const pedidosBar = await Apedpro.pedidosBarListoMes(idMesero);
  for (const pedido of pedidosBar) {
    const cab = await Apedpro.datosPedidosBarCabezeraMes(pedido.pappcodped);
    TodosPedidos.push({
      codigo: pedido.pappcodped,
      mesa: cab.camlnummes,
      pedido: cab.pappcodped,
      meseroNombre: cab.capsnomper,
      meseroApellido: cab.capsapepat,
      hora: cab.capphorped,
      productos: await Adetped.itemsDelPedidoBar(pedido.pappcodped),
      fecha: fechaCorta(cab.cappfecped),
      nroPersonas: cab.cappcanper,
      estado: pedido.estado, // LISTO o ENTREGADO
      repartidor: cab.repartidor,
      zona: "BAR"
    });
  }

  res.render("MeseroPedidosListos", { TodosPedidos: TodosPedidos, idMesero: idMesero });
});

// Marca como ENTREGADA la parte de COCINA o BAR de un pedido.
// Una vez entregado, cocina/bar ya no puede devolverlo a preparación.
router.post("/marcarEntregado/:idPedido/:zona", async (req, res) => {
  const io = req.app.get("io");
  const { idPedido, zona } = req.params;
  const idMesero = req.session.usuario.codigo;

  let entregado = false;
  if (zona === "COCINA") entregado = await Apedpro.marcarEntregadoCocina(idPedido, idMesero);
  if (zona === "BAR") entregado = await Apedpro.marcarEntregadoBar(idPedido, idMesero);

  if (!entregado) {
    return res.json({ success: false, mensaje: "No se pudo marcar entregado (ya no está LISTO o no es tu pedido)" });
  }

  // Tiempo real:
  io.emit("estadoPedidoCambiado", { idPedido, zona, estado: "ENTREGADO" }); // cocina/bar e historial
  io.emit("pedidoEntregado", { idPedido, zona }); // "Pedidos listos": cambia el botón por ENTREGADO
  io.emit("restarPedidoListo", { idMesero }); // contador del menú principal

  return res.json({ success: true });
});

// =================================================================
// HISTORIAL DE PEDIDOS (HU05)
// =================================================================

// (hoy, fechaCorta y estadoSeccion vienen de Services/formato.js)

// Pantalla del historial (la lista se carga aparte, por fetch)
router.get("/historial", (req, res) => {
  res.render("MeseroHistorial", { fechaHoy: fechaCorta(hoy()) });
});

// Lista de pedidos del mesero: SOLO los de hoy
router.get("/historial/lista", async (req, res) => {
  const pedidos = await Apedpro.historialMesero(req.session.usuario.codigo, hoy());

  // Todos los productos de esos pedidos en una sola consulta
  const items = await Adetped.itemsDeVariosPedidos(pedidos.map((p) => p.pappcodped));

  const historial = pedidos.map((p) => ({
    codigo: p.pappcodped,
    mesa: p.camlnummes,
    hora: p.capphorped,
    personas: p.cappcanper,
    total: Number(p.capptotpag),
    mesero: p.mesero,
    cocinero: p.cocinero, // null si nadie lo tomó todavía
    bartender: p.bartender,
    repartidor: p.repartidor, // solo en pedidos delivery
    cobrado: p.fappcodcaj !== null, // true cuando caja ya lo cobró
    cancelado: p.cappactcoc !== true && p.cappactbar !== true, // no queda nada que cobrar
    cocina: estadoSeccion(p.cappactcoc, p.cappestcoc),
    bar: estadoSeccion(p.cappactbar, p.cappestbar),
    productos: items.filter((i) => i.fadpcodped === p.pappcodped)
  }));

  res.render("MeseroHistorialLista", { historial });
});

export default router;

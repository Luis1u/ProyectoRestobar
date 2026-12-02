import { Router } from "express";

import Reportes, { STOCK_BAJO } from "../Models/reportes.js";
import Aclient from "../Models/aclient.js";
import Arepart from "../Models/arepart.js";
import Acatpro from "../Models/acatpro.js";
import Aproduc from "../Models/aproduc.js";
import { guardarPedidoTransaccional } from "../Services/guardarPedido.js";
import { avisarCocinaYBar } from "../Services/avisosPedido.js";
import { avisarRepartidor } from "../Services/entregaDelivery.js";
import { hoy, fechaCorta, estadoSeccion, leerDatosMesa, TIPO_DELIVERY, MESA_DELIVERY } from "../Services/formato.js";

const router = Router();

router.get("/principal", async (req, res) => {
  res.render("Principal_Administracion", { usuario: req.session.usuario });
});

// =================================================================
// RESUMEN DEL NEGOCIO (HU21) - se actualiza en tiempo real
// =================================================================
router.get("/resumen", async (req, res) => {
  const dia = hoy();

  // Todas las consultas a la vez (no dependen una de otra)
  const [ventas, cuentas, pedidos, mesas, trabajo, semana, masVendidos, stockBajo, metodosHoy, meseros] =
    await Promise.all([
      Reportes.ventasDeHoy(),
      Reportes.cuentasAbiertas(),
      Reportes.pedidosDeHoy(),
      Reportes.estadoMesas(),
      Reportes.trabajoEnCurso(),
      Reportes.ventasUltimos7Dias(),
      Reportes.productosVendidos(dia, dia, 5),
      Reportes.stockBajo(),
      Reportes.ventasPorMetodo(dia, dia),
      Reportes.ventasPorMesero(dia, dia)
    ]);

  // ---- Caja de hoy: consumo - descuentos = cobrado = efectivo + QR + tarjeta ----
  const caja = {
    cobros: ventas.cobros || 0,
    consumo: Number(ventas.consumo || 0),
    descuentos: Number(ventas.descuentos || 0),
    conDescuento: ventas.con_descuento || 0,
    total: Number(ventas.total || 0)
  };
  caja.ticketPromedio = caja.cobros > 0 ? caja.total / caja.cobros : 0;
  // Siempre los 3 métodos, aunque alguno no tenga cobros (así se ve que está en 0)
  caja.metodos = ["EFECTIVO", "QR", "TARJETA"].map((metodo) => {
    const fila = metodosHoy.find((m) => m.capgmetpag === metodo);
    return { metodo, cobros: fila?.cobros || 0, total: Number(fila?.total || 0) };
  });

  // ---- Por cobrar: separado por tipo (una mesa NO es lo mismo que un para llevar) ----
  const porCobrar = { total: 0, listas: 0, totalListas: 0, mesas: 0, llevar: 0, delivery: 0 };
  const cuentasAbiertas = cuentas.map((c) => {
    const monto = Number(c.monto);
    porCobrar.total += monto;
    if (c.lista) {
      porCobrar.listas++;
      porCobrar.totalListas += monto;
    }
    if (c.tipo === "LOCAL") porCobrar.mesas++;
    if (c.tipo === "LLEVAR") porCobrar.llevar++;
    if (c.tipo === "DELIVERY") porCobrar.delivery++;
    return { ...c, monto };
  });

  // ---- Cocina y bar: { COCINA: { ESPERA: 2, EN_PREPARACION: 1, LISTO: 0 }, BAR: {...} } ----
  const enCurso = {
    COCINA: { ESPERA: 0, EN_PREPARACION: 0, LISTO: 0 },
    BAR: { ESPERA: 0, EN_PREPARACION: 0, LISTO: 0 }
  };
  trabajo.forEach((t) => (enCurso[t.zona][t.estado] = t.cantidad));

  // ---- Barras de los últimos 7 días: el día que más vendió mide 100% ----
  const maximo = Math.max(1, ...semana.map((d) => Number(d.total)));
  const dias = semana.map((d, i) => ({
    etiqueta: new Date(d.fecha).toLocaleDateString("es-BO", { weekday: "short", day: "2-digit", timeZone: "UTC" }),
    total: Number(d.total),
    porcentaje: Math.round((Number(d.total) / maximo) * 100),
    esHoy: i === semana.length - 1
  }));
  const totalSemana = dias.reduce((suma, d) => suma + d.total, 0);

  const mesasOcupadas = mesas.filter((m) => m.camlestmes === "OCUPADO");
  const personasEnMesas = mesasOcupadas.reduce((suma, m) => suma + (Number(m.personas) || 0), 0);

  res.render("AdministradorResumen", {
    fecha: fechaCorta(dia),
    hora: new Date().toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit", hour12: false }),
    caja,
    porCobrar,
    cuentasAbiertas,
    pedidos: {
      total: pedidos.total || 0,
      cancelados: pedidos.cancelados || 0,
      cobrados: pedidos.cobrados || 0,
      mesa: pedidos.mesa || 0,
      llevar: pedidos.llevar || 0,
      delivery: pedidos.delivery || 0
    },
    mesas,
    mesasOcupadas: mesasOcupadas.length,
    personasEnMesas,
    enCurso,
    dias,
    totalSemana,
    masVendidos,
    stockBajo,
    STOCK_BAJO,
    meseros: meseros.map((m) => ({ ...m, cobrado: Number(m.cobrado), pendiente: Number(m.pendiente) }))
  });
});

// =================================================================
// PEDIDOS DE HOY (todos los meseros) - se actualiza en tiempo real
// =================================================================
router.get("/pedidos", async (req, res) => {
  const dia = hoy();
  const filas = await Reportes.pedidos(dia, dia);

  const pedidos = filas.map((p) => ({
    codigo: p.pappcodped,
    hora: p.capphorped,
    mesa: p.titulo, // "5", "PARA LLEVAR - JUAN" o "DELIVERY - JUAN"
    repartidor: p.repartidor,
    mesero: p.mesero,
    cocina: estadoSeccion(p.cappactcoc, p.cappestcoc),
    bar: estadoSeccion(p.cappactbar, p.cappestbar),
    cancelado: p.cappactcoc !== true && p.cappactbar !== true,
    cobrado: p.fappcodcaj !== null,
    total: Number(p.capptotpag)
  }));

  res.render("AdministradorPedidos", { pedidos, fecha: fechaCorta(dia) });
});

// =================================================================
// PEDIDO DELIVERY (solo el administrador)
// Paso 1: elegir cliente, mesero que recibe el pedido, repartidor y dirección.
// Paso 2: elegir los productos (misma pantalla que usa el mesero).
// El mesero recibe el pedido, lo entrega al repartidor y ahí se le manda el WhatsApp.
// =================================================================

// Paso 1: formulario
router.get("/delivery/nuevo", async (req, res) => {
  const [clientes, meseros, repartidores] = await Promise.all([
    new Aclient().listaActiva(),
    Reportes.listaMeseros(),
    new Arepart().listaActiva()
  ]);
  res.render("AdministradorDelivery", { clientes, meseros, repartidores });
});

// Paso 2: con los datos elegidos se abre la pantalla de productos
router.post("/delivery/productos", async (req, res) => {
  const { codCliente, codMesero, codRepartidor } = req.body;

  const cliente = new Aclient();
  cliente.pacecodcli = codCliente;
  const repartidor = new Arepart();
  repartidor.parpcodrep = codRepartidor;
  const meseros = await Reportes.listaMeseros();

  const datosValidos =
    (await cliente.obtenerDatos()) && cliente.caceestcli &&
    (await repartidor.obtenerDatos()) && repartidor.carpestrep &&
    meseros.some((m) => m.pauscodusu === codMesero);
  if (!datosValidos) return res.redirect("/administrador/principal");

  const direccion = String(req.body.direccion || "").trim().toUpperCase() || cliente.cacedircli;
  const mesero = meseros.find((m) => m.pauscodusu === codMesero);

  res.render("MeseroSeleccionProductos", {
    categorias: await new Acatpro().listaActiva(),
    datosMesa: { tipo: TIPO_DELIVERY, codCliente, codMesero, codRepartidor, direccion, codMesa: MESA_DELIVERY, nroPersonas: 0 },
    modo: "DELIVERY",
    aviso: `Delivery para ${cliente.cacerazsoc} · Entrega: ${direccion} · Mesero: ${mesero.nombre} · Repartidor: ${repartidor.nombre}`
  });
});

// Lista de productos de una categoría (la misma que usa el mesero)
router.get("/obtenerProductos/:idCat", async (req, res) => {
  const productos = await new Aproduc().listaProCat(req.params.idCat);
  res.render("ListaProductosPorCat", { productos });
});

// Guarda el pedido delivery. El pedido queda a nombre del mesero elegido.
router.post("/delivery/guardar", async (req, res) => {
  const io = req.app.get("io");
  const datos = leerDatosMesa(req.body.datosMesa);
  const meseros = await Reportes.listaMeseros();
  if (!datos || !meseros.some((m) => m.pauscodusu === datos.codMesero)) {
    return res.json({ success: false, tipo: "DATOS_INVALIDOS", mensaje: "Elige el mesero que recibirá el pedido" });
  }

  const resultado = await guardarPedidoTransaccional({
    productos: req.body.productos,
    datosMesa: { ...datos, tipo: TIPO_DELIVERY }, // siempre DELIVERY, aunque el navegador mande otra cosa
    codUsuario: datos.codMesero
  });
  if (!resultado.success) return res.json(resultado);

  // Tiempo real: stock, cocina/bar y el mesero asignado
  try {
    io.emit("stockActualizado", { productos: resultado.stockActualizado });
    await avisarCocinaYBar(io, resultado.codPedido, resultado.hayComida ? "NUEVO" : null, resultado.hayBebida ? "NUEVO" : null);
    io.emit("deliveryAsignado", { idMesero: datos.codMesero, idPedido: resultado.codPedido });
  } catch (error) {
    console.error("Delivery guardado, pero falló el envío por socket:", error);
  }

  // Se le manda el pedido al repartidor por WhatsApp (o se prepara el enlace para que el administrador lo envíe)
  const whatsapp = await avisarRepartidor(resultado.codPedido);

  return res.json({ success: true, url: "/administrador/delivery/exito", whatsapp });
});

router.get("/delivery/exito", (req, res) => {
  res.render("MensajePagina", {
    tipo: "exito",
    titulo: "Delivery enviado",
    texto: "El pedido ya aparece en cocina y bar, y el mesero asignado fue avisado.",
    botones: [
      { texto: "Otro delivery", href: "/administrador/principal?ir=delivery", estilo: "secundario" },
      { texto: "Volver al panel", href: "/administrador/principal", estilo: "primario" }
    ]
  });
});

export default router;

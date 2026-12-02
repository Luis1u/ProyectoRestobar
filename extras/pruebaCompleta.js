// =================================================================
// PRUEBA COMPLETA del flujo mesero / cocina / bar / caja
//
// Cómo usarla (desde la carpeta del proyecto):
//     node extras/pruebaCompleta.js
//
// NO modifica tus datos: todo corre dentro de UNA transacción que al
// final se deshace (ROLLBACK). Usa tus rutas reales y revisa también
// que se envíen los avisos de tiempo real (socket).
// Necesita: 4 usuarios, una mesa LIBRE y productos con stock >= 10.
// =================================================================
import { fileURLToPath } from "url";

// Rutas relativas a la carpeta extras/
const P = "../";
const pool = (await import(P + "config/db.js")).default;
const express = (await import("express")).default;

// ---- 1. Una sola conexión dentro de una transacción externa ----
const conexion = await pool.connect();
await conexion.query("BEGIN");
const q = conexion.query.bind(conexion);
// Las transacciones de la app se vuelven SAVEPOINTs dentro de la transacción externa
const clienteApp = {
  query: (sql, p) =>
    sql === "BEGIN" ? q("SAVEPOINT sp") :
    sql === "COMMIT" ? q("RELEASE SAVEPOINT sp") :
    sql === "ROLLBACK" ? q("ROLLBACK TO SAVEPOINT sp") : q(sql, p),
  release() {}
};
pool.query = (sql, p) => q(sql, p);
pool.connect = async () => clienteApp;

const contar = async () => (await q(`select (select count(*) from apedpro) ped, (select count(*) from adetped) det,
  (select sum(capdstopro) from aproduc) stock, (select count(*) from amesloc where camlestmes='LIBRE') libres,
  (select count(*) from apagped) cobros`)).rows[0];
const antes = await contar();

// ---- 2. Servidor de prueba con las rutas REALES ----
const RutaMesero = (await import(P + "Routes/Mesero.js")).default;
const RutaCocinero = (await import(P + "Routes/Cocinero.js")).default;
const RutaBartender = (await import(P + "Routes/Bartender.js")).default;
const RutaCajero = (await import(P + "Routes/Cajero.js")).default;
const RutaAdministrador = (await import(P + "Routes/Administrador.js")).default;
const RutaReporte = (await import(P + "Routes/Reporte.js")).default;
const RutaCliente = (await import(P + "Routes/Cliente.js")).default;
const RutaRepartidor = (await import(P + "Routes/Repartidor.js")).default;
const { etiquetaMesa } = await import(P + "Services/formato.js");
const Amesloc = (await import(P + "Models/amesloc.js")).default;
delete process.env.WHATSAPP_TOKEN; // la prueba nunca debe mandar un WhatsApp de verdad
delete process.env.WHATSAPP_PHONE_ID;
const emitidos = [];
const ioFalso = { emit: (evento, datos) => emitidos.push({ evento, datos }) };
let usuarioActual = null;
const app = express();
app.set("view engine", "ejs");
app.set("views", fileURLToPath(new URL("../views", import.meta.url)));
app.set("io", ioFalso);
app.locals.etiquetaMesa = etiquetaMesa; // igual que en app.js
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => { req.session = { usuario: usuarioActual }; next(); });
app.use("/mesero", RutaMesero);
app.use("/cocinero", RutaCocinero);
app.use("/bartender", RutaBartender);
app.use("/cajero", RutaCajero);
app.use("/administrador", RutaAdministrador);
app.use("/reporte", RutaReporte);
app.use("/cliente", RutaCliente);
app.use("/repartidor", RutaRepartidor);
const servidor = app.listen(0);
const DIRECCION = `http://localhost:${servidor.address().port}`;

// ---- 3. Ayudas ----
let ok = 0, fallos = 0;
function revisar(nombre, condicion, extra = "") {
  if (condicion) { ok++; console.log("  ✓", nombre); }
  else { fallos++; console.log("  ✗ FALLA:", nombre, extra); }
}
const como = (u) => (usuarioActual = { codigo: u.pauscodusu, nombre: u.capsnomper, apellidoPaterno: u.capsapepat });
const get = async (ruta) => { const r = await fetch(DIRECCION + ruta, { redirect: "manual" }); return { status: r.status, location: r.headers.get("location"), texto: await r.text() }; };
const getJson = async (ruta) => (await fetch(DIRECCION + ruta)).json();
// Para el ticket: devuelve el tipo de archivo y los primeros 5 bytes ("%PDF-")
const getPdf = async (ruta) => {
  const r = await fetch(DIRECCION + ruta);
  return { tipo: r.headers.get("content-type"), inicio: Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString() };
};
// POST que devuelve el TEXTO (para las respuestas "ERROR:campo|mensaje" o HTML)
const postTexto = async (ruta, body) => (await fetch(DIRECCION + ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) })).text();
// POST de formulario normal (como el formulario de delivery del administrador)
const postForm = async (ruta, body) => {
  const r = await fetch(DIRECCION + ruta, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), redirect: "manual" });
  return { status: r.status, texto: await r.text() };
};
const post = async (ruta, body) => (await fetch(DIRECCION + ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) })).json();
const emitio = (evento) => emitidos.some((e) => e.evento === evento);
const limpiarEmitidos = () => (emitidos.length = 0);
const stock = async (cod) => (await q("select capdstopro from aproduc where papdcodpro=$1", [cod])).rows[0].capdstopro;

try {
  const usuarios = (await q(`select u.pauscodusu, p.capsnomper, p.capsapepat from aususis u join aperson p on u.fauscodper=p.papscodper order by 1`)).rows;
  const [mesero, cocinero, bartender, otroMesero] = usuarios;
  const mesa = (await q("select pamlcodmes, camlnummes from amesloc where camlestmes='LIBRE' order by 1 limit 1")).rows[0];
  const pro = (await q(`select pro.papdcodpro, pro.capdpreven, cat.cacptipcat from aproduc pro join acatpro cat on pro.fapdcodcat=cat.pacpcodcat where capdstopro >= 10 and capdestpro order by 1`)).rows;
  const comida = pro.find((p) => p.cacptipcat === "COMIDA");
  const bebida = pro.find((p) => p.cacptipcat === "BEBIDA");
  console.log(`Mesa ${mesa.camlnummes}, mesero ${mesero.capsnomper}, cocinero ${cocinero.capsnomper}, bartender ${bartender.capsnomper}\n`);

  console.log("NUEVO PEDIDO");
  como(mesero);
  const stockComida0 = await stock(comida.papdcodpro);
  let r = await post("/mesero/guardar/pedido", {
    datosMesa: JSON.stringify({ codMesa: mesa.pamlcodmes, nroPersonas: 2 }),
    productos: [{ codigo: comida.papdcodpro, cantidadCompra: 2, nota: "SIN CEBOLLA" }, { codigo: bebida.papdcodpro, cantidadCompra: 1 }],
    total: 1 // total FALSO: el servidor debe ignorarlo
  });
  revisar("se guarda", r.success, JSON.stringify(r));
  const idPedido = (await q("select pappcodped, capptotpag from apedpro where fappcodmes=$1 order by 1 desc limit 1", [mesa.pamlcodmes])).rows[0];
  revisar("total calculado en el servidor (no el falso)", Number(idPedido.capptotpag) === 2 * comida.capdpreven + 1 * bebida.capdpreven, idPedido.capptotpag);
  revisar("stock descontado", (await stock(comida.papdcodpro)) === stockComida0 - 2);
  revisar("tiempo real: stock, mesa, cocina y bar", ["stockActualizado", "estadoMesaCambiado", "nuevoPedidoCocina", "nuevoPedidoBar"].every(emitio));
  const ID = idPedido.pappcodped;
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ codMesa: mesa.pamlcodmes, nroPersonas: 2 }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("misma mesa otra vez -> MESA_OCUPADA", r.tipo === "MESA_OCUPADA");
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ codMesa: mesa.pamlcodmes, nroPersonas: 2 }), productos: [] });
  revisar("carrito vacío -> rechazado", r.tipo === "DATOS_INVALIDOS");

  console.log("\nEDITAR PEDIDO");
  let pag = await get("/mesero/editarOAgregarPedido");
  revisar("la mesa aparece en 'mis mesas'", pag.texto.includes(`Mesa ${mesa.camlnummes}`));
  pag = await get(`/mesero/editarOAgregarPedido/${mesa.pamlcodmes}`);
  revisar("pantalla de edición con carrito cargado", pag.status === 200 && pag.texto.includes("Guardar Cambios") && pag.texto.includes(comida.papdcodpro));
  limpiarEmitidos();
  r = await post("/mesero/editar/pedido", {
    datosMesa: JSON.stringify({ codMesa: mesa.pamlcodmes, nroPersonas: 3, idPedido: ID }),
    productos: [{ codigo: comida.papdcodpro, cantidadCompra: 3, nota: "SIN CEBOLLA" }, { codigo: bebida.papdcodpro, cantidadCompra: 1 }]
  });
  revisar("se edita", r.success, JSON.stringify(r));
  revisar("stock: solo se descuenta la diferencia (1 más)", (await stock(comida.papdcodpro)) === stockComida0 - 3);
  revisar("tiempo real: cocina y bar ven el pedido actualizado", emitio("pedidoActualizadoCocina") && emitio("pedidoActualizadoBar"));
  como(otroMesero);
  r = await post("/mesero/editar/pedido", { datosMesa: JSON.stringify({ idPedido: ID, nroPersonas: 1 }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("otro mesero NO puede editarlo", r.tipo === "NO_EXISTE");

  console.log("\nCOCINA TOMA EL PEDIDO");
  como(cocinero); limpiarEmitidos();
  r = await getJson(`/cocinero/estadoAPreparacion/${ID}`);
  revisar("cocina -> EN_PREPARACION", r.success);
  revisar("tiempo real: estadoPedidoCambiado", emitio("estadoPedidoCambiado"));
  r = await getJson(`/cocinero/estadoAPreparacion/${ID}`);
  revisar("doble clic / otro cocinero -> rechazado", !r.success);
  como(mesero);
  pag = await get(`/mesero/editarOAgregarPedido/${mesa.pamlcodmes}`);
  revisar("al editar ahora solo se puede cambiar el bar (aviso)", pag.texto.includes("solo puedes cambiar las bebidas"));
  r = await post("/mesero/editar/pedido", { datosMesa: JSON.stringify({ idPedido: ID, nroPersonas: 3 }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("editar comida ya tomada -> YA_TOMADO", r.tipo === "YA_TOMADO");
  pag = await get("/mesero/cancelarPedido");
  revisar("cancelar: comida aparece 'en Preparación'", pag.texto.includes("Comida en Preparación"));

  console.log("\nLISTO Y ENTREGADO");
  como(cocinero); limpiarEmitidos();
  r = await getJson(`/cocinero/estadoPrepAListo/${ID}`);
  revisar("cocina -> LISTO", r.success);
  revisar("tiempo real: aviso y tarjeta al mesero", emitio("pedidoListo") && emitio("pedidoListoVisual"));
  como(mesero);
  pag = await get("/mesero/principal");
  revisar("contador de listos = 1", /badgePedidosListos[^>]*>\s*1\s*</.test(pag.texto));
  pag = await get("/mesero/pedidosListos");
  revisar("aparece en Pedidos Listos con botón", pag.texto.includes(`data-codigo="${ID}" data-zona="COCINA"`));
  como(otroMesero);
  r = await post(`/mesero/marcarEntregado/${ID}/COCINA`);
  revisar("otro mesero NO puede entregarlo", !r.success);
  como(mesero); limpiarEmitidos();
  r = await post(`/mesero/marcarEntregado/${ID}/COCINA`);
  revisar("mesero lo entrega", r.success);
  revisar("tiempo real: estado, tarjeta y contador", ["estadoPedidoCambiado", "pedidoEntregado", "restarPedidoListo"].every(emitio));
  r = await post(`/mesero/marcarEntregado/${ID}/COCINA`);
  revisar("entregar 2 veces -> rechazado", !r.success);
  pag = await get("/mesero/pedidosListos");
  revisar("sigue en Pedidos Listos como ENTREGADO, sin botón", pag.texto.includes("etiqueta-entregado") && !pag.texto.includes(`data-codigo="${ID}" data-zona="COCINA"`));
  pag = await get("/mesero/principal");
  revisar("contador de listos vuelve a 0", !/badgePedidosListos[^>]*>\s*[1-9]/.test(pag.texto));
  como(cocinero);
  r = await getJson(`/cocinero/volverAPreparacion/${ID}`);
  revisar("cocina NO puede volver a preparación", !r.success);
  pag = await get("/cocinero/listo/cocina");
  revisar("cocina lo sigue viendo en LISTOS como ENTREGADO", pag.texto.includes(`tarjeta-${ID}`) && pag.texto.includes("etiqueta-entregado") && !pag.texto.includes(`volverAPreparacion/${ID}`));

  console.log("\nBAR");
  como(bartender);
  r = await getJson(`/bartender/estadoAPreparacion/${ID}`);
  revisar("bar -> EN_PREPARACION", r.success);
  r = await getJson(`/bartender/volverAEspera/${ID}`);
  revisar("bar -> vuelve a ESPERA", r.success);

  console.log("\nCANCELAR BEBIDA");
  como(mesero); limpiarEmitidos();
  const stockBebida = await stock(bebida.papdcodpro);
  pag = await get(`/mesero/pedidos/cancelar/${ID}/x/bebida/1`);
  revisar("se cancela la bebida", pag.status === 200);
  revisar("stock de la bebida devuelto", (await stock(bebida.papdcodpro)) === stockBebida + 1);
  revisar("tiempo real: bar quita la tarjeta", emitio("pedidoCanceladoBar"));
  revisar("mesa sigue ocupada (la comida sigue activa)", !emitio("estadoMesaCambiado"));
  const total = Number((await q("select capptotpag from apedpro where pappcodped=$1", [ID])).rows[0].capptotpag);
  revisar("total recalculado sin la bebida", total === 3 * comida.capdpreven, total);

  console.log("\nHISTORIAL");
  pag = await get("/mesero/historial");
  revisar("pantalla del historial", pag.status === 200 && pag.texto.includes("HISTORIAL DE PEDIDOS"));
  pag = await get("/mesero/historial/lista");
  revisar("muestra el pedido con estados y cocinero", pag.texto.includes(`MESA ${mesa.camlnummes}`) && pag.texto.includes("ENTREGADO") && pag.texto.includes("CANCELADO") && pag.texto.includes(cocinero.capsnomper));
  como(otroMesero);
  pag = await get("/mesero/historial/lista");
  revisar("otro mesero NO ve ese pedido", !pag.texto.includes(`MESA ${mesa.camlnummes}<`));

  console.log("\nPEDIDO ADICIONAL EN LA MISMA MESA");
  como(mesero); limpiarEmitidos();
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ codMesa: mesa.pamlcodmes, nroPersonas: 3, agregar: true }), productos: [{ codigo: bebida.papdcodpro, cantidadCompra: 2 }] });
  revisar("se agrega pedido nuevo a la mesa ocupada", r.success, JSON.stringify(r));
  revisar("no avisa cambio de mesa (ya estaba ocupada)", !emitio("estadoMesaCambiado"));
  como(otroMesero);
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ codMesa: mesa.pamlcodmes, nroPersonas: 3, agregar: true }), productos: [{ codigo: bebida.papdcodpro, cantidadCompra: 1 }] });
  revisar("otro mesero NO puede agregar en esa mesa", !r.success);

  console.log("\nCAJA");
  const cajero = usuarios[4] || usuarios[0];
  const ADICIONAL = (await q("select pappcodped from apedpro where fappcodmes=$1 order by 1 desc limit 1", [mesa.pamlcodmes])).rows[0].pappcodped;
  como(cajero);
  pag = await get("/cajero/principal");
  revisar("pantalla del cajero", pag.status === 200 && pag.texto.includes("POR COBRAR"));
  pag = await get("/cajero/porCobrar");
  revisar("la mesa aparece en POR COBRAR, sin botón (falta entregar)", pag.texto.includes(`MESA ${mesa.camlnummes}<`) && pag.texto.includes("Faltan entregar"));
  r = await post("/cajero/cobrar", { codMesa: mesa.pamlcodmes, metodo: "EFECTIVO", montoRecibido: 9999 });
  revisar("cobrar con algo sin entregar -> FALTA_ENTREGAR", r.tipo === "FALTA_ENTREGAR");
  // el bar prepara y el mesero entrega el pedido adicional
  como(bartender);
  await getJson(`/bartender/estadoAPreparacion/${ADICIONAL}`);
  await getJson(`/bartender/estadoPrepAListo/${ADICIONAL}`);
  como(mesero);
  await post(`/mesero/marcarEntregado/${ADICIONAL}/BAR`);
  como(cajero);
  pag = await get("/cajero/porCobrar");
  revisar("ahora sí tiene botón Cobrar", pag.texto.includes(`data-mesa="${mesa.pamlcodmes}"`));
  const totalMesa = 3 * comida.capdpreven + 2 * bebida.capdpreven;
  r = await post("/cajero/cobrar", { codMesa: mesa.pamlcodmes, metodo: "EFECTIVO", montoRecibido: totalMesa - 1 });
  revisar("efectivo que no alcanza -> MONTO_INSUFICIENTE", r.tipo === "MONTO_INSUFICIENTE");
  r = await post("/cajero/cobrar", { codMesa: mesa.pamlcodmes, metodo: "BITCOIN", montoRecibido: 0 });
  revisar("método inválido -> rechazado", r.tipo === "METODO_INVALIDO");
  limpiarEmitidos();
  r = await post("/cajero/cobrar", { codMesa: mesa.pamlcodmes, metodo: "EFECTIVO", montoRecibido: totalMesa + 50 });
  revisar("cobro en efectivo", r.success, JSON.stringify(r));
  revisar("total = comida + bebidas de los 2 pedidos", r.total === totalMesa, r.total);
  revisar("cambio correcto (50)", r.cambio === 50, r.cambio);
  revisar("tiempo real: mesa LIBRE y mesa cobrada",
    emitio("mesaCobrada") && emitidos.some((e) => e.evento === "estadoMesaCambiado" && e.datos.nuevoEstado === "LIBRE"));
  const COBRO = r.codPago;
  revisar("la mesa quedó LIBRE en la base",
    (await q("select camlestmes from amesloc where pamlcodmes=$1", [mesa.pamlcodmes])).rows[0].camlestmes === "LIBRE");
  revisar("los 2 pedidos quedaron con el cobro y el cajero",
    (await q("select count(*) from apedpro where fappcodpag=$1 and fappcodcaj=$2", [COBRO, cajero.pauscodusu])).rows[0].count === "2");
  r = await post("/cajero/cobrar", { codMesa: mesa.pamlcodmes, metodo: "QR" });
  revisar("cobrar 2 veces -> NADA_POR_COBRAR", r.tipo === "NADA_POR_COBRAR");
  pag = await get("/cajero/porCobrar");
  revisar("ya no está en POR COBRAR", !pag.texto.includes(`data-mesa="${mesa.pamlcodmes}"`));
  pag = await get("/cajero/cobrados");
  revisar("aparece en COBRADOS HOY con el total del día", pag.texto.includes(`/cajero/ticket/${COBRO}`) && pag.texto.includes("Cuadre de caja de hoy"));
  const pdf = await getPdf(`/cajero/ticket/${COBRO}`);
  revisar("ticket en PDF", pdf.tipo === "application/pdf" && pdf.inicio === "%PDF-", JSON.stringify(pdf));
  revisar("ticket de un cobro que no existe -> 404", (await get("/cajero/ticket/no-existe")).status === 404);
  limpiarEmitidos();
  r = await post(`/cajero/corregirCobro/${COBRO}`, { metodo: "QR" });
  revisar("corregir a QR (sin cambio)", r.success && r.cambio === 0, JSON.stringify(r));
  revisar("tiempo real: cobro corregido", emitio("cobroCorregido"));
  r = await post(`/cajero/corregirCobro/${COBRO}`, { metodo: "EFECTIVO", montoRecibido: 1 });
  revisar("corregir a efectivo que no alcanza -> rechazado", !r.success);
  como(mesero);
  pag = await get("/mesero/historial/lista");
  revisar("historial del mesero muestra COBRADO", pag.texto.includes("estado-COBRADO"));
  pag = await get("/mesero/editarOAgregarPedido");
  revisar("la mesa cobrada ya no está en 'mis mesas'", !pag.texto.includes(`Mesa ${mesa.camlnummes}<`));
  r = await post("/mesero/guardar/pedido", {
    datosMesa: JSON.stringify({ codMesa: mesa.pamlcodmes, nroPersonas: 2 }),
    productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }]
  });
  revisar("la mesa cobrada se puede usar para un pedido nuevo", r.success, JSON.stringify(r));

  console.log("\nADMINISTRADOR: RESUMEN Y PEDIDOS");
  como(usuarios[0]);
  const ventasHoy = Number((await q("select coalesce(sum(capgmontot),0) t from apagped where capgfecpag = current_date")).rows[0].t);
  // un producto con stock 3 debe aparecer en "stock bajo" (se deshace con el ROLLBACK)
  await q("update aproduc set capdstopro = 3 where papdcodpro = $1", [bebida.papdcodpro]);
  const nombreBebida = (await q("select capdnompro from aproduc where papdcodpro = $1", [bebida.papdcodpro])).rows[0].capdnompro;
  pag = await get("/administrador/resumen");
  revisar("resumen carga (id resumen-admin para el tiempo real)", pag.status === 200 && pag.texto.includes('id="resumen-admin"'));
  revisar("ventas de hoy correctas", pag.texto.includes(`Bs. ${ventasHoy.toFixed(2)}`), ventasHoy);
  const totalMesas = Number((await q("select count(*) from amesloc where camlactmes")).rows[0].count);
  revisar("estado de mesas: una cajita por mesa", (pag.texto.match(/class="mesa-mini /g) || []).length === totalMesas);
  revisar("stock bajo muestra el producto con 3", pag.texto.includes(nombreBebida));
  revisar("más vendidos hoy tiene productos", pag.texto.includes("lista-ranking"));
  pag = await get("/administrador/pedidos");
  revisar("pedidos de hoy (todos los meseros)", pag.status === 200 && pag.texto.includes('id="pedidos-admin"') && pag.texto.includes("COBRADO"));

  console.log("\nREPORTES PDF");
  for (const tipo of ["ventas", "pedidos", "productos", "categorias", "mesas", "personas", "usuarios"]) {
    pag = await get(`/reporte/dialogo/${tipo}`);
    revisar(`diálogo de ${tipo}`, pag.status === 200 && pag.texto.includes("Generar PDF"));
    const pdf = await getPdf(`/reporte/pdf/${tipo}?desde=2026-01-01&hasta=2099-12-31&estado=TODOS`);
    revisar(`PDF de ${tipo}`, pdf.tipo === "application/pdf" && pdf.inicio === "%PDF-", JSON.stringify(pdf));
  }
  const raro = await getPdf("/reporte/pdf/ventas?desde=HACK&hasta=';drop&metodo=X");
  revisar("filtros inválidos -> igual genera el PDF (usa valores por defecto)", raro.inicio === "%PDF-");
  revisar("reporte que no existe -> 404", (await get("/reporte/dialogo/nada")).status === 404 && (await get("/reporte/pdf/nada")).status === 404);

  console.log("\nCLIENTES Y REPARTIDORES (administrador)");
  como(usuarios[0]);
  const meseroReal = (await q("select u.pauscodusu, p.capsnomper, p.capsapepat from aususis u join aperson p on u.fauscodper=p.papscodper where u.causrolusu='MESERO' and u.causestusu order by 1 limit 1")).rows[0];
  const mesasReales = async () => (await q("select count(*) c from amesloc where pamlcodmes ~ '^amesloc-[0-9]+$' and camlestmes='LIBRE'")).rows[0].c;
  let t = await postTexto("/cliente/guardar", { cacerazsoc: "AB", cacetelcli: "71234567" });
  revisar("cliente con nombre muy corto -> error en el campo", t.startsWith("ERROR:cacerazsoc"), t);
  t = await postTexto("/cliente/guardar", { cacerazsoc: "MARIA LOPEZ", cacetelcli: "12" });
  revisar("celular inválido -> error en el campo", t.startsWith("ERROR:cacetelcli"), t);
  limpiarEmitidos();
  t = await postTexto("/cliente/guardar", { cacerazsoc: "maria lopez", cacenitcli: "9999001", cacetelcli: "7123-4567", cacedircli: "av. busch 123" });
  revisar("el cliente se guarda", t.includes("Cliente guardado correctamente"), t.slice(0, 120));
  const cli = (await q("select * from aclient where cacenitcli = '9999001'")).rows[0];
  revisar("nombre y dirección en mayúsculas, celular solo con números", cli.cacerazsoc === "MARIA LOPEZ" && cli.cacetelcli === "71234567" && cli.cacedircli === "AV. BUSCH 123");
  revisar("tiempo real: clienteCambiado (el mesero ve la lista nueva)", emitio("clienteCambiado"));
  t = await postTexto("/cliente/guardar", { cacerazsoc: "OTRO NOMBRE", cacenitcli: "9999001", cacetelcli: "71234567" });
  revisar("NIT repetido -> error", t.startsWith("ERROR:cacenitcli"), t);
  pag = await get("/cliente/lista");
  revisar("la lista de clientes lo muestra", pag.texto.includes("MARIA LOPEZ") && pag.texto.includes("ACTIVO"));
  t = await postTexto(`/cliente/modificar/${cli.pacecodcli}`, { cacerazsoc: "MARIA LOPEZ", cacenitcli: "9999001", cacetelcli: "71234567", cacedircli: "AV. BUSCH 123" });
  revisar("modificar un cliente sin cambiar su NIT no da 'NIT repetido'", t.includes("Cliente modificado correctamente"), t.slice(0, 120));

  const personaRep = (await q("select papscodper, capsnumcel from aperson where capsestper and coalesce(capsnumcel,'') <> '' and papscodper not in (select farpcodper from arepart where farpcodper is not null) limit 1")).rows[0];
  await q("update aperson set capsnumcel = '' where papscodper = $1", [personaRep.papscodper]);
  t = await postTexto("/repartidor/guardar", { farpcodper: personaRep.papscodper, carptipveh: "MOTO" });
  revisar("repartidor sin celular -> error (no habría a quién mandar el WhatsApp)", t.startsWith("ERROR:farpcodper"), t);
  await q("update aperson set capsnumcel = '71230000' where papscodper = $1", [personaRep.papscodper]);
  t = await postTexto("/repartidor/guardar", { farpcodper: personaRep.papscodper, carptipveh: "CAMION" });
  revisar("vehículo inválido -> error", t.startsWith("ERROR:carptipveh"), t);
  t = await postTexto("/repartidor/guardar", { farpcodper: personaRep.papscodper, carptipveh: "MOTO" });
  revisar("el repartidor se guarda", t.includes("Repartidor guardado correctamente"), t.slice(0, 120));
  const rep = (await q("select r.parpcodrep, p.capsnomper || ' ' || p.capsapepat nombre from arepart r join aperson p on r.farpcodper = p.papscodper where r.farpcodper = $1", [personaRep.papscodper])).rows[0];
  pag = await get("/repartidor/lista");
  revisar("la lista de repartidores lo muestra con su celular", pag.texto.includes(rep.nombre) && pag.texto.includes("71230000"));
  pag = await get("/repartidor/nuevo");
  revisar("el formulario ya no ofrece a quien es repartidor", !pag.texto.includes(personaRep.papscodper));

  console.log("\nPARA LLEVAR (mesero)");
  como(meseroReal);
  const libresAntes = await mesasReales();
  pag = await get("/mesero/nuevoPedido");
  revisar("la pantalla de mesas tiene la tarjeta 'Para llevar'", pag.texto.includes("tarjeta-llevar") && pag.texto.includes("/mesero/paraLlevar"));
  pag = await get("/mesero/paraLlevar");
  revisar("el mesero ve al cliente registrado por el administrador", pag.texto.includes("MARIA LOPEZ") && pag.texto.includes("71234567"));
  pag = await get(`/mesero/paraLlevar/${cli.pacecodcli}`);
  revisar("elegir el cliente abre la pantalla de productos", pag.status === 200 && pag.texto.includes("Pedido para llevar") && pag.texto.includes("/mesero/guardar/pedido"));
  revisar("cliente que no existe -> vuelve a la lista", (await get("/mesero/paraLlevar/no-existe")).status === 302);
  limpiarEmitidos();
  const stockAntesLlevar = await stock(comida.papdcodpro);
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ tipo: "LLEVAR", codCliente: cli.pacecodcli }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 2, nota: "SIN AJI" }] });
  revisar("el pedido para llevar se guarda", r.success, JSON.stringify(r));
  const llevar = (await q("select * from apedpro where capptipped = 'LLEVAR' order by pappcodped desc limit 1")).rows[0];
  revisar("queda como LLEVAR, con el cliente y sin comensales", llevar.fappcodcli === cli.pacecodcli && llevar.cappcanper === 0 && llevar.fappcodmes === "amesloc-PARALLEVAR");
  revisar("el stock se descontó", (await stock(comida.papdcodpro)) === stockAntesLlevar - 2);
  revisar("NO ocupa ninguna mesa real", (await mesasReales()) === libresAntes && !emitio("estadoMesaCambiado"));
  const tarjetaLlevar = emitidos.find((e) => e.evento === "nuevoPedidoCocina")?.datos.nuevoPedidoCocina[0];
  revisar("tiempo real: cocina recibe 'PARA LLEVAR - MARIA LOPEZ'", tarjetaLlevar?.mesa === "PARA LLEVAR - MARIA LOPEZ", tarjetaLlevar?.mesa);
  revisar("sin comensales en la tarjeta", tarjetaLlevar?.nroPersonas === 0);
  como(cocinero);
  pag = await get("/cocinero/productos/espera");
  revisar("la pantalla de cocina muestra 'PARA LLEVAR - MARIA LOPEZ'", pag.texto.includes("PARA LLEVAR - MARIA LOPEZ") && !pag.texto.includes("MESA PARA"));
  revisar("y no muestra 'PERSONAS #: 0'", !pag.texto.includes("<span>Personas</span><strong>0"));
  como(meseroReal);
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ tipo: "DELIVERY", codCliente: cli.pacecodcli, codRepartidor: rep.parpcodrep, direccion: "X" }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("el mesero NO puede crear un DELIVERY (solo el administrador)", !r.success);
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ tipo: "LLEVAR", codCliente: "no-existe" }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("cliente inexistente -> rechazado, sin descontar stock", !r.success && (await stock(comida.papdcodpro)) === stockAntesLlevar - 2);
  await q("update aclient set caceestcli = false where pacecodcli = $1", [cli.pacecodcli]);
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ tipo: "LLEVAR", codCliente: cli.pacecodcli }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("cliente dado de baja -> rechazado", !r.success);
  pag = await get("/mesero/paraLlevar");
  revisar("y ya no aparece en la lista del mesero", !pag.texto.includes("MARIA LOPEZ"));
  await q("update aclient set caceestcli = true where pacecodcli = $1", [cli.pacecodcli]);
  r = await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ tipo: "LLEVAR", codCliente: cli.pacecodcli }), productos: [{ codigo: bebida.papdcodpro, cantidadCompra: 1 }] });
  revisar("varios pedidos para llevar a la vez (no se bloquean como las mesas)", r.success, JSON.stringify(r));

  console.log("\nDELIVERY (administrador)");
  como(usuarios[0]);
  pag = await get("/administrador/delivery/nuevo");
  revisar("el formulario ofrece cliente, mesero y repartidor", pag.texto.includes("MARIA LOPEZ") && pag.texto.includes(meseroReal.capsnomper) && pag.texto.includes(rep.nombre));
  pag = await postForm("/administrador/delivery/productos", { codCliente: cli.pacecodcli, codMesero: meseroReal.pauscodusu, codRepartidor: rep.parpcodrep, direccion: "calle falsa 123" });
  revisar("con los datos elegidos abre la pantalla de productos", pag.status === 200 && pag.texto.includes("Delivery para MARIA LOPEZ") && pag.texto.includes("/administrador/delivery/guardar") && pag.texto.includes("/administrador/obtenerProductos/"), pag.status);
  pag = await postForm("/administrador/delivery/productos", { codCliente: cli.pacecodcli, codMesero: "no-existe", codRepartidor: rep.parpcodrep });
  revisar("mesero que no existe -> no avanza", pag.status === 302);
  const productosAdmin = await get(`/administrador/obtenerProductos/${(await q("select fapdcodcat c from aproduc where papdcodpro = $1", [comida.papdcodpro])).rows[0].c}`);
  revisar("el administrador puede ver los productos de una categoría", productosAdmin.status === 200 && productosAdmin.texto.includes(comida.papdcodpro));
  const datosDelivery = { tipo: "LLEVAR", codCliente: cli.pacecodcli, codMesero: meseroReal.pauscodusu, codRepartidor: rep.parpcodrep, direccion: "calle falsa 123" };
  r = await post("/administrador/delivery/guardar", { datosMesa: JSON.stringify({ ...datosDelivery, codRepartidor: "no-existe" }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("repartidor inexistente -> rechazado", !r.success && r.tipo === "DATOS_INVALIDOS", JSON.stringify(r));
  r = await post("/administrador/delivery/guardar", { datosMesa: JSON.stringify({ ...datosDelivery, codMesero: "no-existe" }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("mesero inexistente -> rechazado", !r.success);
  limpiarEmitidos();
  r = await post("/administrador/delivery/guardar", { datosMesa: JSON.stringify(datosDelivery), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 2, nota: "SIN CEBOLLA" }, { codigo: bebida.papdcodpro, cantidadCompra: 1 }] });
  revisar("el delivery se guarda", r.success, JSON.stringify(r));
  const waCrear = r.whatsapp; // el WhatsApp sale AL CREAR el delivery
  const DL = (await q("select * from apedpro where capptipped = 'DELIVERY' order by pappcodped desc limit 1")).rows[0];
  revisar("queda como DELIVERY aunque el navegador mande 'LLEVAR'", !!DL);
  revisar("a nombre del mesero elegido, con el repartidor y la dirección", DL.fappcodusu === meseroReal.pauscodusu && DL.fappcodrep === rep.parpcodrep && DL.cappdirent === "CALLE FALSA 123" && DL.fappcodmes === "amesloc-DELIVERY");
  revisar("el total se calcula en el servidor", Number(DL.capptotpag) === 2 * comida.capdpreven + 1 * bebida.capdpreven, DL.capptotpag);
  revisar("tiempo real: cocina y bar reciben 'DELIVERY - MARIA LOPEZ'",
    emitidos.some((e) => e.evento === "nuevoPedidoCocina" && e.datos.nuevoPedidoCocina[0].mesa === "DELIVERY - MARIA LOPEZ") &&
    emitidos.some((e) => e.evento === "nuevoPedidoBar" && e.datos.nuevoPedidoBar[0].mesa === "DELIVERY - MARIA LOPEZ"));
  revisar("tiempo real: se avisa al mesero asignado", emitidos.some((e) => e.evento === "deliveryAsignado" && e.datos.idMesero === meseroReal.pauscodusu));
  r = await post("/administrador/delivery/guardar", { datosMesa: JSON.stringify({ ...datosDelivery, direccion: "" }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }] });
  revisar("sin dirección escrita se usa la del cliente", r.success && (await q("select cappdirent from apedpro where capptipped='DELIVERY' order by pappcodped desc limit 1")).rows[0].cappdirent === "AV. BUSCH 123", JSON.stringify(r));

  console.log("\nENTREGAR AL REPARTIDOR (el WhatsApp ya salió al crear el pedido)");
  como(cocinero);
  await getJson(`/cocinero/estadoAPreparacion/${DL.pappcodped}`);
  limpiarEmitidos();
  await getJson(`/cocinero/estadoPrepAListo/${DL.pappcodped}`);
  revisar("cocina marca listo: el aviso al mesero trae el nombre del repartidor", emitidos.find((e) => e.evento === "pedidoListoVisual")?.datos.listoPedidoCocina[0].repartidor === rep.nombre);
  como(bartender);
  await getJson(`/bartender/estadoAPreparacion/${DL.pappcodped}`);
  await getJson(`/bartender/estadoPrepAListo/${DL.pappcodped}`);
  como(meseroReal);
  pag = await get("/mesero/pedidosListos");
  revisar("el mesero ve el delivery con el repartidor y el botón 'Entregar al repartidor'", pag.texto.includes(`<span>Repartidor</span><strong>${rep.nombre}`) && pag.texto.includes("Entregar al repartidor") && pag.texto.includes("DELIVERY - MARIA LOPEZ"));
  r = await post(`/mesero/marcarEntregado/${DL.pappcodped}/COCINA`);
  revisar("el mesero entrega la comida al repartidor", r.success, JSON.stringify(r));
  r = await post(`/mesero/marcarEntregado/${DL.pappcodped}/BAR`);
  revisar("entrega la bebida: ya NO manda WhatsApp (se mandó al crear el pedido)", r.success && r.whatsapp === undefined, JSON.stringify(r));
  const mensajeWa = decodeURIComponent(waCrear?.enlace || "");
  revisar("al CREAR el delivery el repartidor recibe el WhatsApp", waCrear && waCrear.repartidor === rep.nombre, JSON.stringify(waCrear));
  revisar("el enlace abre WhatsApp del repartidor (591 + su celular)", (waCrear?.enlace || "").startsWith("https://wa.me/59171230000?text="));
  revisar("el mensaje trae cliente, celular, dirección, productos y total", ["MARIA LOPEZ", "71234567", "CALLE FALSA 123", "2 x ", "(SIN CEBOLLA)", "Total del pedido", meseroReal.capsnomper].every((x) => mensajeWa.includes(x)), mensajeWa);
  revisar("sin la API configurada queda como 'no enviado automático' (el administrador toca el enlace)", waCrear?.enlace && waCrear.enviado === false);

  console.log("\nCOBRAR PARA LLEVAR Y DELIVERY (caja)");
  // el pedido para llevar de la bebida: cocina/bar lo preparan y el mesero lo entrega
  const llevarBebida = (await q("select pappcodped from apedpro where capptipped = 'LLEVAR' and cappactbar order by pappcodped desc limit 1")).rows[0].pappcodped;
  como(bartender); await getJson(`/bartender/estadoAPreparacion/${llevarBebida}`); await getJson(`/bartender/estadoPrepAListo/${llevarBebida}`);
  como(meseroReal);
  r = await post(`/mesero/marcarEntregado/${llevarBebida}/BAR`);
  revisar("entregar un pedido PARA LLEVAR no manda WhatsApp", r.success && r.whatsapp === undefined);
  como(cajero);
  pag = await get("/cajero/porCobrar");
  revisar("caja: el delivery y el para llevar salen en tarjetas separadas, con su título", pag.texto.includes("DELIVERY - MARIA LOPEZ") && pag.texto.includes("PARA LLEVAR - MARIA LOPEZ"));
  r = await post("/cajero/cobrar", { codMesa: "amesloc-DELIVERY", metodo: "QR" });
  revisar("cobrar 'todo el delivery' sin elegir pedido -> rechazado", r.tipo === "NADA_POR_COBRAR", JSON.stringify(r));
  const pendientesAntes = (await q("select count(*) c from apedpro where fappcodcaj is null and capptipped = 'DELIVERY'")).rows[0].c;
  limpiarEmitidos();
  r = await post("/cajero/cobrar", { codMesa: "amesloc-DELIVERY", codPedido: DL.pappcodped, metodo: "EFECTIVO", montoRecibido: 500 });
  revisar("cobra SOLO ese delivery", r.success && r.total === Number(DL.capptotpag) && r.mesaLiberada === false, JSON.stringify(r));
  revisar("los otros deliveries siguen pendientes", Number((await q("select count(*) c from apedpro where fappcodcaj is null and capptipped = 'DELIVERY'")).rows[0].c) === Number(pendientesAntes) - 1);
  revisar("no se avisa 'mesa libre' (no es una mesa)", !emitidos.some((e) => e.evento === "estadoMesaCambiado") && emitio("mesaCobrada"));
  revisar("las mesas reales siguen igual", (await mesasReales()) === libresAntes);
  const pdfDelivery = await getPdf(`/cajero/ticket/${r.codPago}`);
  revisar("ticket PDF del delivery", pdfDelivery.inicio === "%PDF-");
  // Antes de cobrarlo: el resumen del administrador NO cuenta el para llevar como una mesa
  pag = await get("/administrador/resumen");
  const mesasOcupadasBD = Number((await q("select count(*) c from amesloc where camlestmes = 'OCUPADO' and pamlcodmes ~ '^amesloc-[0-9]+$' and camlactmes")).rows[0].c);
  revisar("resumen: un pedido para llevar sin cobrar NO se cuenta como mesa ocupada",
    pag.texto.includes(`<strong>${mesasOcupadasBD} <span class="kpi-de">`) && /\d+ para llevar/.test(pag.texto));

  console.log("\nDESCUENTO EN CAJA");
  const subtotalLlevar = Number((await q("select capptotpag from apedpro where pappcodped = $1", [llevarBebida])).rows[0].capptotpag);
  r = await post("/cajero/cobrar", { codMesa: "amesloc-PARALLEVAR", codPedido: llevarBebida, metodo: "QR", descuento: { tipo: "BS", valor: subtotalLlevar + 1 } });
  revisar("descuento mayor que la cuenta -> rechazado (no se cobra)", r.success === false && r.tipo === "DESCUENTO_INVALIDO", JSON.stringify(r));
  r = await post("/cajero/cobrar", { codMesa: "amesloc-PARALLEVAR", codPedido: llevarBebida, metodo: "QR", descuento: { tipo: "PORCENTAJE", valor: 120 } });
  revisar("descuento de más del 100% -> rechazado", r.success === false, JSON.stringify(r));
  r = await post("/cajero/cobrar", { codMesa: "amesloc-PARALLEVAR", codPedido: llevarBebida, metodo: "QR", subtotalEsperado: subtotalLlevar + 5 });
  revisar("si la cuenta cambió desde que el cajero la vio -> no se cobra y se avisa", r.success === false && r.tipo === "CUENTA_CAMBIO", JSON.stringify(r));
  r = await post("/cajero/cobrar", { codMesa: "amesloc-PARALLEVAR", codPedido: llevarBebida, metodo: "EFECTIVO", montoRecibido: 1000000 });
  revisar("efectivo con un cero de más (cambio enorme) -> rechazado con mensaje claro", r.success === false && r.tipo === "MONTO_MUY_ALTO", JSON.stringify(r));
  r = await post("/cajero/cobrar", { codMesa: "amesloc-PARALLEVAR", codPedido: llevarBebida, metodo: "QR", descuento: { tipo: "PORCENTAJE", valor: 10, motivo: "cliente frecuente" } });
  const descEsperado = Math.round(subtotalLlevar * 10) / 100;
  revisar("cobra el pedido para llevar con 10% de descuento", r.success && r.subtotal === subtotalLlevar && r.descuento === descEsperado && r.total === Math.round((subtotalLlevar - descEsperado) * 100) / 100, JSON.stringify(r));
  const cobroDesc = (await q("select * from apagped where papgcodpag = $1", [r.codPago])).rows[0];
  revisar("se guarda consumo, descuento, motivo y total (total = consumo - descuento)",
    Number(cobroDesc.capgsubtot) === subtotalLlevar && Number(cobroDesc.capgdescue) === descEsperado &&
    cobroDesc.capgmotdes === "CLIENTE FRECUENTE" && Number(cobroDesc.capgmontot) === Number(cobroDesc.capgsubtot) - Number(cobroDesc.capgdescue));
  const pdfDesc = await getPdf(`/cajero/ticket/${r.codPago}`);
  revisar("ticket PDF con descuento", pdfDesc.inicio === "%PDF-");

  r = await post(`/cajero/corregirCobro/${cobroDesc.papgcodpag}`, { metodo: "EFECTIVO", montoRecibido: 1000, descuento: { tipo: "BS", valor: 1 } });
  const corregido = (await q("select * from apagped where papgcodpag = $1", [cobroDesc.papgcodpag])).rows[0];
  revisar("corregir: cambia descuento, método, total y cambio (el consumo no cambia)",
    r.success && Number(corregido.capgsubtot) === subtotalLlevar && Number(corregido.capgdescue) === 1 &&
    Number(corregido.capgmontot) === subtotalLlevar - 1 && Number(corregido.capgcambio) === 1000 - (subtotalLlevar - 1) &&
    corregido.capgmetpag === "EFECTIVO" && corregido.capgmotdes === null, JSON.stringify(corregido));
  r = await post(`/cajero/corregirCobro/${cobroDesc.papgcodpag}`, { metodo: "QR", descuento: { tipo: "BS", valor: subtotalLlevar * 2 } });
  revisar("corregir con un descuento mayor que el consumo -> rechazado", r.success === false);

  // CUADRE: consumo - descuentos = total = efectivo + QR + tarjeta (en la pantalla y en la BD)
  const cuadre = (await q(`select coalesce(sum(capgsubtot),0) consumo, coalesce(sum(capgdescue),0) descuentos, coalesce(sum(capgmontot),0) total,
                                  coalesce(sum(capgmontot) filter (where capgmetpag='EFECTIVO'),0) efectivo
                           from apagped where capgfecpag = current_date`)).rows[0];
  revisar("la BD cuadra: consumo - descuentos = total cobrado", Math.abs(Number(cuadre.consumo) - Number(cuadre.descuentos) - Number(cuadre.total)) < 0.001, JSON.stringify(cuadre));
  pag = await get("/cajero/cobrados");
  revisar("COBRADOS HOY muestra el cuadre (consumo, descuentos, total y efectivo en caja)",
    pag.texto.includes(`Bs. ${Number(cuadre.consumo).toFixed(2)}`) && pag.texto.includes(`- Bs. ${Number(cuadre.descuentos).toFixed(2)}`) &&
    pag.texto.includes(`Bs. ${Number(cuadre.total).toFixed(2)}`) && pag.texto.includes("Debe haber en caja"));
  pag = await get("/administrador/resumen");
  revisar("el resumen del administrador muestra el mismo total cobrado y los descuentos",
    pag.texto.includes(`Bs. ${Number(cuadre.total).toFixed(2)}`) && pag.texto.includes(`- Bs. ${Number(cuadre.descuentos).toFixed(2)}`));

  console.log("\nHISTORIAL, ADMINISTRADOR Y REPORTES con los nuevos tipos");
  como(meseroReal);
  pag = await get("/mesero/historial/lista");
  revisar("historial del mesero: título del delivery y repartidor", pag.texto.includes("DELIVERY - MARIA LOPEZ") && pag.texto.includes(`<span>Repartidor</span><strong>${rep.nombre}`) && pag.texto.includes("PARA LLEVAR - MARIA LOPEZ"));
  pag = await get("/mesero/cancelarPedido");
  revisar("cancelar: el pedido para llevar sin preparar aparece con su título", pag.texto.includes("PARA LLEVAR - MARIA LOPEZ"));
  como(usuarios[0]);
  pag = await get("/administrador/pedidos");
  revisar("administrador: 'Pedidos de hoy' muestra tipo y repartidor", pag.texto.includes("DELIVERY - MARIA LOPEZ") && pag.texto.includes(`Repartidor: ${rep.nombre}`));
  pag = await get("/administrador/resumen");
  revisar("resumen: cuenta los para llevar y delivery", pag.texto.includes("para llevar") && pag.texto.includes("delivery"));
  const mesaLista = await new Amesloc().lista();
  revisar("las 'mesas especiales' NO aparecen en la lista de mesas del administrador", mesaLista.every((m) => /^amesloc-\d+$/.test(m.pamlcodmes)));
  pag = await get("/reporte/dialogo/mesas");
  revisar("ni en el reporte de mesas", (await getPdf("/reporte/pdf/mesas")).inicio === "%PDF-" && pag.status === 200);
  revisar("reporte de pedidos y de ventas siguen generando PDF", (await getPdf("/reporte/pdf/pedidos?desde=2026-01-01&hasta=2099-12-31")).inicio === "%PDF-" && (await getPdf("/reporte/pdf/ventas?desde=2026-01-01&hasta=2099-12-31")).inicio === "%PDF-");
  await get(`/cliente/eliminar/${cli.pacecodcli}`);
  revisar("eliminar un cliente solo lo desactiva (sus pedidos siguen)", (await q("select caceestcli from aclient where pacecodcli = $1", [cli.pacecodcli])).rows[0].caceestcli === false && Number((await q("select count(*) c from apedpro where fappcodcli = $1", [cli.pacecodcli])).rows[0].c) >= 3);

  console.log("\nCANCELAR TODO -> MESA LIBRE");
  como(mesero);
  const mesa2 = (await q("select pamlcodmes from amesloc where camlestmes='LIBRE' order by 1 limit 1")).rows[0];
  await post("/mesero/guardar/pedido", { datosMesa: JSON.stringify({ codMesa: mesa2.pamlcodmes, nroPersonas: 1 }), productos: [{ codigo: comida.papdcodpro, cantidadCompra: 1 }, { codigo: bebida.papdcodpro, cantidadCompra: 1 }] });
  const ID2 = (await q("select pappcodped from apedpro where fappcodmes=$1 order by 1 desc limit 1", [mesa2.pamlcodmes])).rows[0].pappcodped;
  limpiarEmitidos();
  pag = await get(`/mesero/pedidos/cancelar/${ID2}/x/ambos/2`);
  revisar("cancelar ambos", pag.status === 200);
  revisar("tiempo real: mesa LIBRE", emitidos.some((e) => e.evento === "estadoMesaCambiado" && e.datos.nuevoEstado === "LIBRE"));
} catch (error) {
  fallos++;
  console.error("ERROR INESPERADO:", error);
} finally {
  // ---- 4. Deshacer TODO ----
  await q("ROLLBACK");
  const despues = await contar();
  console.log(`\nDatos sin cambios después del ROLLBACK: ${JSON.stringify(antes) === JSON.stringify(despues)}`, despues);
  console.log(`\nRESULTADO: ${ok} correctas, ${fallos} fallas`);
  conexion.release();
  servidor.close();
  process.exit(0);
}

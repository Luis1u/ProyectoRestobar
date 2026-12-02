import { Router } from "express";

import Reportes, { STOCK_BAJO } from "../Models/reportes.js";
import { enviarReportePDF } from "../Services/reportePDF.js";
import { hoy, fechaCorta, bs, numero, estadoSeccion, TEXTO_ESTADO, etiquetaMesa } from "../Services/formato.js";

const router = Router();

// =================================================================
// LEER LOS FILTROS QUE LLEGAN DEL DIÁLOGO (siempre con un valor válido)
// =================================================================

// Fecha "YYYY-MM-DD"; si viene mal o vacía, se usa hoy
function leerFecha(texto) {
  return /^\d{4}-\d{2}-\d{2}$/.test(texto || "") ? texto : hoy();
}

// Solo acepta valores de la lista; si no, usa el primero
function leerOpcion(valor, permitidas) {
  return permitidas.includes(valor) ? valor : permitidas[0];
}

// Desde / hasta, en el orden correcto aunque los pongan al revés
function leerRango(query) {
  const desde = leerFecha(query.desde);
  const hasta = leerFecha(query.hasta);
  return desde <= hasta ? { desde, hasta } : { desde: hasta, hasta: desde };
}

function textoRango({ desde, hasta }) {
  return desde === hasta ? `Fecha: ${fechaCorta(desde)}` : `Desde ${fechaCorta(desde)} hasta ${fechaCorta(hasta)}`;
}

// "ACTIVO" / "INACTIVO" para columnas de estado (true / false)
const activo = (valor) => (valor ? "ACTIVO" : "INACTIVO");

// =================================================================
// CADA REPORTE: título y cómo se arma (resumen + tablas)
// Para agregar un reporte nuevo, solo se agrega una entrada aquí
// y sus filtros en views/ReporteDialogo.ejs
// =================================================================
const REPORTES = {
  personas: {
    titulo: "Reporte de Personas",
    async armar(q) {
      const estado = leerOpcion(q.estado, ["TODOS", "ACTIVOS", "INACTIVOS"]);
      const filas = await Reportes.personas(estado);
      return {
        filtros: `Estado: ${estado}`,
        resumen: [["Personas", String(filas.length)]],
        tablas: [{
          titulo: "Personas registradas",
          columnas: [
            { titulo: "Nro", ancho: 0.5, alinear: "center" }, { titulo: "CI", ancho: 1 },
            { titulo: "Nombre completo", ancho: 2.4 }, { titulo: "Celular", ancho: 1 },
            { titulo: "Correo", ancho: 2 }, { titulo: "Sexo", ancho: 0.6, alinear: "center" },
            { titulo: "Estado", ancho: 1 }
          ],
          filas: filas.map((p, i) => [
            i + 1, p.capsnumcid, `${p.capsnomper} ${p.capsapepat} ${p.capsapemat || ""}`.trim(),
            p.capsnumcel, p.capscorele, p.capssexper, activo(p.capsestper)
          ])
        }]
      };
    }
  },

  usuarios: {
    titulo: "Reporte de Usuarios",
    async armar(q) {
      const rol = leerOpcion(q.rol, ["TODOS", "ADMINISTRADOR", "MESERO", "COCINERO", "BARTENDER", "CAJERO"]);
      const estado = leerOpcion(q.estado, ["TODOS", "ACTIVOS", "INACTIVOS"]);
      const filas = await Reportes.usuarios(rol, estado);
      return {
        filtros: `Rol: ${rol} · Estado: ${estado}`,
        resumen: [["Usuarios", String(filas.length)]],
        tablas: [{
          titulo: "Usuarios del sistema",
          columnas: [
            { titulo: "Nro", ancho: 0.5, alinear: "center" }, { titulo: "Nombre", ancho: 2.4 },
            { titulo: "CI", ancho: 1 }, { titulo: "Usuario (login)", ancho: 1.6 },
            { titulo: "Rol", ancho: 1.4 }, { titulo: "Estado", ancho: 1 }
          ],
          filas: filas.map((u, i) => [i + 1, u.nombre, u.capsnumcid, u.causnomlog, u.causrolusu, activo(u.causestusu)])
        }]
      };
    }
  },

  productos: {
    titulo: "Reporte de Productos",
    async armar(q) {
      const categorias = await Reportes.listaCategorias();
      const categoria = leerOpcion(q.categoria, ["TODAS", ...categorias.map((c) => c.pacpcodcat)]);
      const estado = leerOpcion(q.estado, ["TODOS", "ACTIVOS", "INACTIVOS"]);
      const soloStockBajo = q.stockBajo === "SI";
      const filas = await Reportes.productos(categoria, estado, soloStockBajo);

      const nombreCategoria = categorias.find((c) => c.pacpcodcat === categoria)?.cacpnomcat || "TODAS";
      const conStockBajo = filas.filter((p) => p.capdstopro <= STOCK_BAJO).length;
      return {
        filtros: `Categoría: ${nombreCategoria} · Estado: ${estado}${soloStockBajo ? ` · Solo stock bajo (${STOCK_BAJO} o menos)` : ""}`,
        resumen: [["Productos", String(filas.length)], [`Stock bajo (${STOCK_BAJO} o menos)`, String(conStockBajo)]],
        tablas: [{
          titulo: "Productos",
          columnas: [
            { titulo: "Nro", ancho: 0.5, alinear: "center" }, { titulo: "Producto", ancho: 2.6 },
            { titulo: "Categoría", ancho: 1.5 }, { titulo: "Tipo", ancho: 1 },
            { titulo: "Precio", ancho: 1.1, alinear: "right" }, { titulo: "Stock", ancho: 0.8, alinear: "center" },
            { titulo: "Stock diario", ancho: 0.9, alinear: "center" }, { titulo: "Estado", ancho: 1 }
          ],
          filas: filas.map((p, i) => [
            i + 1, p.capdnompro, p.cacpnomcat, p.cacptipcat, bs(p.capdpreven),
            p.capdstopro, p.capdstodia ?? "-", activo(p.capdestpro)
          ])
        }]
      };
    }
  },

  categorias: {
    titulo: "Reporte de Categorías",
    async armar(q) {
      const tipo = leerOpcion(q.tipo, ["TODAS", "COMIDA", "BEBIDA"]);
      const filas = await Reportes.categorias(tipo);
      return {
        filtros: `Tipo: ${tipo}`,
        resumen: [["Categorías", String(filas.length)]],
        tablas: [{
          titulo: "Categorías del menú",
          columnas: [
            { titulo: "Nro", ancho: 0.5, alinear: "center" }, { titulo: "Categoría", ancho: 1.8 },
            { titulo: "Tipo", ancho: 1 }, { titulo: "Descripción", ancho: 2.6 },
            { titulo: "Productos", ancho: 0.9, alinear: "center" }, { titulo: "Estado", ancho: 1 }
          ],
          filas: filas.map((c, i) => [i + 1, c.cacpnomcat, c.cacptipcat, c.cacpdescat, c.productos, activo(c.cacpestcat)])
        }]
      };
    }
  },

  mesas: {
    titulo: "Reporte de Mesas",
    async armar(q) {
      const estado = leerOpcion(q.estado, ["TODAS", "LIBRE", "OCUPADO"]);
      const filas = await Reportes.mesas(estado);
      const libres = filas.filter((m) => m.camlestmes === "LIBRE").length;
      return {
        filtros: `Estado: ${estado}`,
        resumen: [["Mesas", String(filas.length)], ["Libres", String(libres)], ["Ocupadas", String(filas.length - libres)]],
        tablas: [{
          titulo: "Mesas del local",
          columnas: [
            { titulo: "Mesa", ancho: 0.8, alinear: "center" }, { titulo: "Capacidad", ancho: 1, alinear: "center" },
            { titulo: "Estado", ancho: 1.2 }, { titulo: "Ubicación / descripción", ancho: 3 },
            { titulo: "Habilitada", ancho: 1.1 }
          ],
          filas: filas.map((m) => [m.camlnummes, m.camlcapmes, m.camlestmes, m.camldesmes, m.camlactmes ? "SI" : "NO"])
        }]
      };
    }
  },

  ventas: {
    titulo: "Reporte de Ventas",
    async armar(q) {
      const rango = leerRango(q);
      const metodo = leerOpcion(q.metodo, ["TODOS", "EFECTIVO", "QR", "TARJETA"]);
      const [porDia, porMetodo, cobros, vendidos, meseros] = await Promise.all([
        Reportes.ventasPorDia(rango.desde, rango.hasta, metodo),
        Reportes.ventasPorMetodo(rango.desde, rango.hasta),
        Reportes.cobros(rango.desde, rango.hasta, metodo),
        Reportes.productosVendidos(rango.desde, rango.hasta),
        Reportes.ventasPorMesero(rango.desde, rango.hasta)
      ]);

      const total = cobros.reduce((suma, c) => suma + Number(c.capgmontot), 0);
      const descuentos = cobros.reduce((suma, c) => suma + Number(c.capgdescue || 0), 0);
      const dias = porDia.length;
      return {
        filtros: `${textoRango(rango)} · Método: ${metodo}`,
        resumen: [
          ["Consumo", bs(total + descuentos)],
          ["Descuentos", bs(descuentos)],
          ["Total cobrado", bs(total)],
          ["Cobros", String(cobros.length)],
          ["Ticket promedio", bs(cobros.length ? total / cobros.length : 0)],
          ["Promedio por día", bs(dias ? total / dias : 0)] // solo cuenta los días que hubo ventas
        ],
        tablas: [
          {
            titulo: "Ventas por día",
            columnas: [
              { titulo: "Fecha", ancho: 2 }, { titulo: "Cobros", ancho: 1, alinear: "center" },
              { titulo: "Descuentos", ancho: 1.3, alinear: "right" }, { titulo: "Total cobrado", ancho: 1.5, alinear: "right" }
            ],
            filas: porDia.map((d) => [fechaCorta(d.capgfecpag ?? d.fecha), d.cobros, bs(d.descuentos), bs(d.total)])
          },
          {
            titulo: "Ventas por método de pago (todos los métodos)",
            columnas: [{ titulo: "Método", ancho: 2 }, { titulo: "Cobros", ancho: 1, alinear: "center" }, { titulo: "Total", ancho: 1.5, alinear: "right" }],
            filas: porMetodo.map((m) => [m.capgmetpag, m.cobros, bs(m.total)])
          },
          {
            titulo: "Productos vendidos (pedidos no cancelados)",
            columnas: [
              { titulo: "Nro", ancho: 0.5, alinear: "center" }, { titulo: "Producto", ancho: 3 },
              { titulo: "Tipo", ancho: 1 }, { titulo: "Cantidad", ancho: 1, alinear: "center" },
              { titulo: "Total", ancho: 1.3, alinear: "right" }
            ],
            filas: vendidos.map((p, i) => [i + 1, p.capdnompro, p.cacptipcat, p.cantidad, bs(p.total)])
          },
          {
            titulo: "Ventas por mesero (consumo cobrado, antes de descuentos)",
            columnas: [{ titulo: "Mesero", ancho: 2.5 }, { titulo: "Pedidos", ancho: 1, alinear: "center" }, { titulo: "Consumo cobrado", ancho: 1.5, alinear: "right" }],
            filas: meseros.map((m) => [m.mesero, m.pedidos, bs(m.cobrado)])
          },
          {
            titulo: "Detalle de cobros",
            columnas: [
              { titulo: "Cobro #", ancho: 0.8, alinear: "center" }, { titulo: "Fecha", ancho: 1.1 },
              { titulo: "Hora", ancho: 0.7 }, { titulo: "Mesa / tipo", ancho: 1.8 },
              { titulo: "Cajero", ancho: 1.6 }, { titulo: "Método", ancho: 1 },
              { titulo: "Desc.", ancho: 0.9, alinear: "right" },
              { titulo: "Total", ancho: 1.1, alinear: "right" }
            ],
            filas: [
              ...cobros.map((c) => [
                numero(c.papgcodpag), fechaCorta(c.capgfecpag), String(c.capghorpag).slice(0, 5),
                etiquetaMesa(c.camlnummes), c.cajero || "-", c.capgmetpag,
                Number(c.capgdescue) > 0 ? bs(c.capgdescue) : "-", bs(c.capgmontot)
              ]),
              ...(cobros.length ? [["", "", "", "", "", "TOTAL", bs(descuentos), bs(total)]] : [])
            ],
            ultimaFilaNegrita: cobros.length > 0
          }
        ]
      };
    }
  },

  pedidos: {
    titulo: "Reporte de Pedidos",
    async armar(q) {
      const rango = leerRango(q);
      const meseros = await Reportes.listaMeseros();
      const mesero = leerOpcion(q.mesero, ["TODOS", ...meseros.map((m) => m.pauscodusu)]);
      const [filas, vendidos] = await Promise.all([
        Reportes.pedidos(rango.desde, rango.hasta, mesero),
        Reportes.productosVendidos(rango.desde, rango.hasta, 10)
      ]);

      const estadoTexto = (activa, estado) => {
        const e = estadoSeccion(activa, estado);
        return e ? TEXTO_ESTADO[e] || e : "-";
      };
      const cancelados = filas.filter((p) => p.cappactcoc !== true && p.cappactbar !== true).length;
      const cobrados = filas.filter((p) => p.fappcodcaj !== null).length;
      const nombreMesero = meseros.find((m) => m.pauscodusu === mesero)?.nombre || "TODOS";

      return {
        filtros: `${textoRango(rango)} · Mesero: ${nombreMesero}`,
        resumen: [
          ["Pedidos", String(filas.length)],
          ["Cobrados", String(cobrados)],
          ["Cancelados", String(cancelados)],
          ["Sin cobrar", String(filas.length - cobrados - cancelados)]
        ],
        tablas: [
          {
            titulo: "Detalle de pedidos (del más nuevo al más viejo)",
            columnas: [
              { titulo: "Pedido #", ancho: 0.8, alinear: "center" }, { titulo: "Fecha", ancho: 1.1 },
              { titulo: "Hora", ancho: 0.7 }, { titulo: "Mesa / tipo", ancho: 1, alinear: "center" },
              { titulo: "Mesero", ancho: 1.7 }, { titulo: "Cocina", ancho: 1.3 }, { titulo: "Bar", ancho: 1.3 },
              { titulo: "Caja", ancho: 1 }, { titulo: "Total", ancho: 1, alinear: "right" }
            ],
            filas: filas.map((p) => [
              numero(p.pappcodped), fechaCorta(p.cappfecped), String(p.capphorped).slice(0, 5), etiquetaMesa(p.titulo),
              p.mesero || "-", estadoTexto(p.cappactcoc, p.cappestcoc), estadoTexto(p.cappactbar, p.cappestbar),
              p.fappcodcaj ? "COBRADO" : "-", bs(p.capptotpag)
            ])
          },
          {
            titulo: "Los 10 productos más pedidos",
            columnas: [{ titulo: "Nro", ancho: 0.5, alinear: "center" }, { titulo: "Producto", ancho: 3 }, { titulo: "Cantidad", ancho: 1, alinear: "center" }],
            filas: vendidos.map((p, i) => [i + 1, p.capdnompro, p.cantidad])
          }
        ]
      };
    }
  }
};

// =================================================================
// RUTAS
// =================================================================

// Diálogo con los filtros de un reporte (se abre al elegirlo en el menú REPORTES)
router.get("/dialogo/:tipo", async (req, res) => {
  const reporte = REPORTES[req.params.tipo];
  if (!reporte) return res.status(404).send("Reporte no encontrado");

  const [categorias, meseros] = await Promise.all([Reportes.listaCategorias(), Reportes.listaMeseros()]);
  res.render("ReporteDialogo", { tipo: req.params.tipo, titulo: reporte.titulo, categorias, meseros, hoy: hoy() });
});

// Genera el PDF con los filtros elegidos (llegan en la URL: ?desde=...&hasta=...)
router.get("/pdf/:tipo", async (req, res) => {
  const reporte = REPORTES[req.params.tipo];
  if (!reporte) return res.status(404).send("Reporte no encontrado");

  const contenido = await reporte.armar(req.query);
  const usuario = req.session.usuario;
  enviarReportePDF(res, {
    titulo: reporte.titulo,
    usuario: `${usuario.nombre} ${usuario.apellidoPaterno}`,
    ...contenido
  });
});

export default router;

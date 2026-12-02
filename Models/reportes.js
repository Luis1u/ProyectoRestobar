import pool from "../config/db.js";
import { TITULO_PEDIDO, TITULO_COBRO, SOLO_MESAS_REALES, UNIR_CLIENTE_Y_REPARTIDOR, NOMBRE_REPARTIDOR } from "./sqlComun.js";

// =================================================================
// CONSULTAS DEL ADMINISTRADOR: resumen del día (HU21) y reportes (HU16, HU17)
// Las fechas llegan como texto "YYYY-MM-DD" (desde / hasta, ambos incluidos).
// Todas devuelven [] (o un objeto con ceros) si hay error, para que la
// pantalla nunca se rompa.
// =================================================================

// Un producto tiene "stock bajo" si le quedan esta cantidad o menos
export const STOCK_BAJO = 5;

class reportes {
  // Devuelve TODAS las filas de una consulta, o [] si hay error
  static async listar(sql, parametros = []) {
    try {
      const resultado = await pool.query(sql, parametros);
      return resultado.rows;
    } catch (error) {
      console.error("Error en consulta de reportes:", error);
      return [];
    }
  }

  // Devuelve SOLO la primera fila, o {} si no hay o hay error
  static async unaFila(sql, parametros = []) {
    const filas = await reportes.listar(sql, parametros);
    return filas[0] || {};
  }

  // =================================================================
  // RESUMEN DEL DÍA (pantalla principal del administrador)
  // =================================================================

  // Cobros de hoy: cantidad, consumo (antes del descuento), descuentos y total cobrado.
  // Siempre cuadra: consumo - descuentos = total
  static async ventasDeHoy() {
    return await reportes.unaFila(
      `SELECT COUNT(*)::int AS cobros,
              COALESCE(SUM(capgmontot), 0) AS total,
              COALESCE(SUM(COALESCE(capgsubtot, capgmontot)), 0) AS consumo,
              COALESCE(SUM(capgdescue), 0) AS descuentos,
              COUNT(*) FILTER (WHERE capgdescue > 0)::int AS con_descuento
       FROM apagped WHERE capgfecpag = CURRENT_DATE`
    );
  }

  // CUENTAS ABIERTAS (lo que falta cobrar), igual que las arma la caja:
  //   pedidos de MESA  -> una cuenta por mesa (todos sus pedidos juntos)
  //   para llevar / delivery -> una cuenta por pedido
  // Cada cuenta: tipo, título, mesero(s), desde qué hora, monto y si ya se puede cobrar
  // (lista = todo lo pedido ya fue ENTREGADO o cancelado).
  static async cuentasAbiertas() {
    return await reportes.listar(
      `SELECT CASE WHEN ped.capptipped = 'LOCAL' THEN ped.fappcodmes ELSE ped.pappcodped END AS clave,
              MIN(ped.capptipped) AS tipo,
              MIN(${TITULO_PEDIDO}) AS titulo,
              string_agg(DISTINCT per.capsnomper || ' ' || per.capsapepat, ', ') AS mesero,
              MIN(ped.capphorped) AS desde,
              COUNT(*)::int AS pedidos,
              MAX(ped.cappcanper)::int AS personas,
              COALESCE(SUM(ped.capptotpag), 0) AS monto,
              BOOL_AND((ped.cappactcoc IS NOT TRUE OR ped.cappestcoc = 'ENTREGADO')
                   AND (ped.cappactbar IS NOT TRUE OR ped.cappestbar = 'ENTREGADO')) AS lista
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       LEFT JOIN aclient cli ON ped.fappcodcli = cli.pacecodcli
       LEFT JOIN aususis usu ON ped.fappcodusu = usu.pauscodusu
       LEFT JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE ped.fappcodcaj IS NULL AND (ped.cappactcoc = true OR ped.cappactbar = true)
       GROUP BY clave
       ORDER BY lista DESC, desde`
    );
  }

  // Pedidos de hoy: por tipo, cuántos se cancelaron completos y cuántos ya se cobraron
  static async pedidosDeHoy() {
    return await reportes.unaFila(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE cappactcoc IS NOT TRUE AND cappactbar IS NOT TRUE)::int AS cancelados,
              COUNT(*) FILTER (WHERE fappcodcaj IS NOT NULL)::int AS cobrados,
              COUNT(*) FILTER (WHERE capptipped = 'LOCAL'
                                 AND (cappactcoc = true OR cappactbar = true))::int AS mesa,
              COUNT(*) FILTER (WHERE capptipped = 'LLEVAR'
                                 AND (cappactcoc = true OR cappactbar = true))::int AS llevar,
              COUNT(*) FILTER (WHERE capptipped = 'DELIVERY'
                                 AND (cappactcoc = true OR cappactbar = true))::int AS delivery
       FROM apedpro WHERE cappfecped = CURRENT_DATE`
    );
  }

  // Mesas REALES activas con su estado y, si están ocupadas, quién la atiende,
  // desde qué hora y cuánto llevan consumido (sin cobrar). Ordenadas por número.
  static async estadoMesas() {
    return await reportes.listar(
      `SELECT mes.pamlcodmes, mes.camlnummes, mes.camlestmes, mes.camlcapmes,
              cuenta.mesero, cuenta.desde, cuenta.personas, COALESCE(cuenta.monto, 0) AS monto
       FROM amesloc mes
       LEFT JOIN (
         SELECT ped.fappcodmes,
                string_agg(DISTINCT per.capsnomper, ', ') AS mesero,
                MIN(ped.capphorped) AS desde,
                MAX(ped.cappcanper)::int AS personas,
                SUM(ped.capptotpag) AS monto
         FROM apedpro ped
         LEFT JOIN aususis usu ON ped.fappcodusu = usu.pauscodusu
         LEFT JOIN aperson per ON usu.fauscodper = per.papscodper
         WHERE ped.capptipped = 'LOCAL' AND ped.fappcodcaj IS NULL
           AND (ped.cappactcoc = true OR ped.cappactbar = true)
         GROUP BY ped.fappcodmes
       ) cuenta ON cuenta.fappcodmes = mes.pamlcodmes
       WHERE mes.camlactmes = true AND ${SOLO_MESAS_REALES.replace("pamlcodmes", "mes.pamlcodmes")}
       ORDER BY LENGTH(mes.camlnummes), mes.camlnummes`
    );
  }

  // Cuántos pedidos hay AHORA en cada estado, en cocina y en bar (sin cobrar)
  // Devuelve filas: { zona: "COCINA", estado: "ESPERA", cantidad: 3 }
  static async trabajoEnCurso() {
    return await reportes.listar(
      `SELECT 'COCINA' AS zona, cappestcoc AS estado, COUNT(*)::int AS cantidad
       FROM apedpro
       WHERE cappactcoc = true AND fappcodcaj IS NULL
         AND cappestcoc IN ('ESPERA', 'EN_PREPARACION', 'LISTO')
       GROUP BY cappestcoc
       UNION ALL
       SELECT 'BAR', cappestbar, COUNT(*)::int
       FROM apedpro
       WHERE cappactbar = true AND fappcodcaj IS NULL
         AND cappestbar IN ('ESPERA', 'EN_PREPARACION', 'LISTO')
       GROUP BY cappestbar`
    );
  }

  // Ventas de los últimos 7 días (incluye los días sin ventas, con 0)
  static async ventasUltimos7Dias() {
    return await reportes.listar(
      `SELECT dia::date AS fecha, COALESCE(SUM(pag.capgmontot), 0) AS total
       FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, interval '1 day') AS dia
       LEFT JOIN apagped pag ON pag.capgfecpag = dia::date
       GROUP BY dia
       ORDER BY dia`
    );
  }

  // Productos con stock bajo (activos), del que tiene menos al que tiene más
  static async stockBajo() {
    return await reportes.listar(
      `SELECT pro.capdnompro, pro.capdstopro, cat.cacpnomcat
       FROM aproduc pro JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
       WHERE pro.capdestpro = true AND pro.capdstopro <= $1
       ORDER BY pro.capdstopro, pro.capdnompro`,
      [STOCK_BAJO]
    );
  }

  // =================================================================
  // CONSULTAS CON RANGO DE FECHAS (resumen y reportes)
  // =================================================================

  // Productos más vendidos: suma de lo pedido en pedidos NO cancelados
  static async productosVendidos(desde, hasta, limite = 1000) {
    return await reportes.listar(
      `SELECT pro.capdnompro, cat.cacptipcat,
              SUM(det.cadpcandet)::int AS cantidad,
              SUM(det.cadpcandet * pro.capdpreven) AS total
       FROM adetped det
       JOIN apedpro ped ON det.fadpcodped = ped.pappcodped
       JOIN aproduc pro ON det.fadpcodpro = pro.papdcodpro
       JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
       WHERE det.cadpestdet = true AND ped.cappfecped BETWEEN $1 AND $2
       GROUP BY pro.capdnompro, cat.cacptipcat
       ORDER BY cantidad DESC, pro.capdnompro
       LIMIT $3`,
      [desde, hasta, limite]
    );
  }

  // Cobros por método de pago
  static async ventasPorMetodo(desde, hasta) {
    return await reportes.listar(
      `SELECT capgmetpag, COUNT(*)::int AS cobros, SUM(capgmontot) AS total
       FROM apagped WHERE capgfecpag BETWEEN $1 AND $2
       GROUP BY capgmetpag ORDER BY total DESC`,
      [desde, hasta]
    );
  }

  // Meseros: pedidos atendidos, consumo ya cobrado de sus pedidos (antes de descuentos)
  // y consumo que todavía está por cobrar
  static async ventasPorMesero(desde, hasta) {
    return await reportes.listar(
      `SELECT per.capsnomper || ' ' || per.capsapepat AS mesero,
              COUNT(*)::int AS pedidos,
              COALESCE(SUM(ped.capptotpag) FILTER (WHERE ped.fappcodcaj IS NOT NULL), 0) AS cobrado,
              COALESCE(SUM(ped.capptotpag) FILTER (WHERE ped.fappcodcaj IS NULL), 0) AS pendiente
       FROM apedpro ped
       JOIN aususis usu ON ped.fappcodusu = usu.pauscodusu
       JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE ped.cappfecped BETWEEN $1 AND $2
         AND (ped.cappactcoc = true OR ped.cappactbar = true)
       GROUP BY mesero
       ORDER BY cobrado DESC, pedidos DESC`,
      [desde, hasta]
    );
  }

  // Total vendido por día (para el reporte de ventas)
  static async ventasPorDia(desde, hasta, metodo) {
    return await reportes.listar(
      `SELECT capgfecpag AS fecha, COUNT(*)::int AS cobros, SUM(capgmontot) AS total,
              SUM(capgdescue) AS descuentos
       FROM apagped
       WHERE capgfecpag BETWEEN $1 AND $2 AND ($3 = 'TODOS' OR capgmetpag = $3)
       GROUP BY capgfecpag ORDER BY capgfecpag`,
      [desde, hasta, metodo]
    );
  }

  // Detalle de cada cobro (para el reporte de ventas)
  static async cobros(desde, hasta, metodo) {
    return await reportes.listar(
      `SELECT pag.papgcodpag, pag.capgfecpag, pag.capghorpag, (${TITULO_COBRO}) AS camlnummes,
              per.capsnomper || ' ' || per.capsapepat AS cajero,
              pag.capgmetpag, pag.capgmontot, pag.capgdescue,
              COALESCE(pag.capgsubtot, pag.capgmontot) AS capgsubtot
       FROM apagped pag
       JOIN amesloc mes ON pag.fapgcodmes = mes.pamlcodmes
       LEFT JOIN aususis usu ON pag.fapgcodcaj = usu.pauscodusu
       LEFT JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE pag.capgfecpag BETWEEN $1 AND $2 AND ($3 = 'TODOS' OR pag.capgmetpag = $3)
       ORDER BY pag.capgfecpag, pag.capghorpag`,
      [desde, hasta, metodo]
    );
  }

  // Pedidos con sus estados y mesero (reporte de pedidos y pantalla "Pedidos").
  // mesero = "TODOS" o el código del usuario
  static async pedidos(desde, hasta, mesero = "TODOS") {
    return await reportes.listar(
      `SELECT ped.pappcodped, ped.cappfecped, ped.capphorped, mes.camlnummes, ped.cappcanper,
              (${TITULO_PEDIDO}) AS titulo, ped.capptipped AS tipo, ${NOMBRE_REPARTIDOR} AS repartidor,
              per.capsnomper || ' ' || per.capsapepat AS mesero,
              ped.cappactcoc, ped.cappestcoc, ped.cappactbar, ped.cappestbar,
              ped.fappcodcaj, ped.capptotpag
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       LEFT JOIN aususis usu ON ped.fappcodusu = usu.pauscodusu
       LEFT JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE ped.cappfecped BETWEEN $1 AND $2 AND ($3 = 'TODOS' OR ped.fappcodusu = $3)
       ORDER BY ped.pappcodped DESC`,
      [desde, hasta, mesero]
    );
  }

  // =================================================================
  // LISTAS PARA LOS REPORTES (con filtros simples)
  // estado: "TODOS", "ACTIVOS" o "INACTIVOS"
  // =================================================================

  static async personas(estado) {
    return await reportes.listar(
      `SELECT capsnumcid, capsnomper, capsapepat, capsapemat, capsnumcel, capscorele, capssexper, capsestper
       FROM aperson
       WHERE ($1 = 'TODOS' OR capsestper = ($1 = 'ACTIVOS'))
       ORDER BY capsapepat, capsnomper`,
      [estado]
    );
  }

  static async usuarios(rol, estado) {
    return await reportes.listar(
      `SELECT usu.causnomlog, usu.causrolusu, usu.causestusu,
              per.capsnomper || ' ' || per.capsapepat AS nombre, per.capsnumcid
       FROM aususis usu JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE ($1 = 'TODOS' OR usu.causrolusu = $1)
         AND ($2 = 'TODOS' OR usu.causestusu = ($2 = 'ACTIVOS'))
       ORDER BY usu.causrolusu, nombre`,
      [rol, estado]
    );
  }

  // categoria = "TODAS" o el código; soloStockBajo = true / false
  static async productos(categoria, estado, soloStockBajo) {
    return await reportes.listar(
      `SELECT pro.capdnompro, cat.cacpnomcat, cat.cacptipcat, pro.capdpreven,
              pro.capdstopro, pro.capdstodia, pro.capdestpro
       FROM aproduc pro JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
       WHERE ($1 = 'TODAS' OR pro.fapdcodcat = $1)
         AND ($2 = 'TODOS' OR pro.capdestpro = ($2 = 'ACTIVOS'))
         AND ($3 = false OR pro.capdstopro <= $4)
       ORDER BY cat.cacpnomcat, pro.capdnompro`,
      [categoria, estado, soloStockBajo, STOCK_BAJO]
    );
  }

  // tipo = "TODAS", "COMIDA" o "BEBIDA"
  static async categorias(tipo) {
    return await reportes.listar(
      `SELECT cat.cacpnomcat, cat.cacptipcat, cat.cacpdescat, cat.cacpestcat,
              COUNT(pro.papdcodpro)::int AS productos
       FROM acatpro cat LEFT JOIN aproduc pro ON pro.fapdcodcat = cat.pacpcodcat
       WHERE ($1 = 'TODAS' OR cat.cacptipcat = $1)
       GROUP BY cat.pacpcodcat
       ORDER BY cat.cacptipcat, cat.cacpnomcat`,
      [tipo]
    );
  }

  // estado = "TODAS", "LIBRE" o "OCUPADO"
  static async mesas(estado) {
    return await reportes.listar(
      `SELECT camlnummes, camlcapmes, camlestmes, camldesmes, camlactmes
       FROM amesloc
       WHERE ${SOLO_MESAS_REALES} AND ($1 = 'TODAS' OR camlestmes = $1)
       ORDER BY LENGTH(camlnummes), camlnummes`,
      [estado]
    );
  }

  // Para los filtros de los diálogos
  static async listaCategorias() {
    return await reportes.listar(`SELECT pacpcodcat, cacpnomcat FROM acatpro ORDER BY cacpnomcat`);
  }

  static async listaMeseros() {
    return await reportes.listar(
      `SELECT usu.pauscodusu, per.capsnomper || ' ' || per.capsapepat AS nombre
       FROM aususis usu JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE usu.causrolusu = 'MESERO'
       ORDER BY nombre`
    );
  }
}

export default reportes;

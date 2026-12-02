import pool from "../config/db.js";
import { TITULO_PEDIDO, TITULO_COBRO, UNIR_CLIENTE_Y_REPARTIDOR, NOMBRE_REPARTIDOR } from "./sqlComun.js";

// =================================================================
// COBROS DE CAJA (tabla apagped)
// Un registro por cada vez que el cajero cobra una mesa.
// El cobro se GUARDA en Services/cobrarMesa.js (en una transacción).
// =================================================================
class apagped {
  // Devuelve TODAS las filas de una consulta, o [] si hay error
  static async listar(sql, parametros = []) {
    try {
      const resultado = await pool.query(sql, parametros);
      return resultado.rows;
    } catch (error) {
      console.error("Error al consultar cobros:", error);
      return [];
    }
  }

  // Pedidos ACTIVOS que todavía NO se cobraron (para la pestaña "POR COBRAR").
  // La ruta los agrupa por mesa.
  static async pedidosPorCobrar() {
    return await apagped.listar(
      `SELECT ped.pappcodped, ped.fappcodmes, (${TITULO_PEDIDO}) AS camlnummes, ped.capptipped AS tipo, ped.capphorped,
              ped.cappactcoc, ped.cappestcoc, ped.cappactbar, ped.cappestbar, ped.cappcanper,
              per.capsnomper || ' ' || per.capsapepat AS mesero,
              cli.cacerazsoc AS cliente, cli.cacetelcli AS telefono, cli.cacenitcli AS nit,
              ${NOMBRE_REPARTIDOR} AS repartidor, ped.cappdirent AS direccion
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       LEFT JOIN aususis usu ON ped.fappcodusu = usu.pauscodusu
       LEFT JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE ped.fappcodcaj IS NULL
         AND (ped.cappactcoc = true OR ped.cappactbar = true)
       ORDER BY ped.pappcodped`
    );
  }

  // Cobros de HOY, del más nuevo al más viejo (pestaña "COBRADOS HOY")
  static async cobrosDeHoy() {
    return await apagped.listar(
      `SELECT pag.papgcodpag, pag.capgmetpag, pag.capgmontot, pag.capgmonrec, pag.capgcambio,
              pag.capghorpag, pag.capgdescue, pag.capgmotdes,
              COALESCE(pag.capgsubtot, pag.capgmontot) AS capgsubtot,
              (${TITULO_COBRO}) AS camlnummes,
              per.capsnomper || ' ' || per.capsapepat AS cajero,
              (SELECT COUNT(*)::int FROM apedpro p2 WHERE p2.fappcodpag = pag.papgcodpag) AS pedidos,
              (SELECT string_agg(DISTINCT perMes.capsnomper || ' ' || perMes.capsapepat, ', ')
               FROM apedpro p3
               JOIN aususis usuMes ON p3.fappcodusu = usuMes.pauscodusu
               JOIN aperson perMes ON usuMes.fauscodper = perMes.papscodper
               WHERE p3.fappcodpag = pag.papgcodpag) AS mesero
       FROM apagped pag
       JOIN amesloc mes ON pag.fapgcodmes = mes.pamlcodmes
       LEFT JOIN aususis usu ON pag.fapgcodcaj = usu.pauscodusu
       LEFT JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE pag.capgfecpag = CURRENT_DATE
       ORDER BY pag.papgcodpag DESC`
    );
  }

  // Todo lo que va en el ticket: datos del cobro + productos agrupados.
  // Devuelve null si el cobro no existe.
  static async datosTicket(codPago) {
    const cobro = await apagped.listar(
      `SELECT pag.papgcodpag, pag.capgmetpag, pag.capgmontot, pag.capgmonrec, pag.capgcambio,
              pag.capgfecpag, pag.capghorpag, (${TITULO_COBRO}) AS camlnummes,
              COALESCE(pag.capgsubtot, pag.capgmontot) AS capgsubtot, pag.capgdescue, pag.capgmotdes,
              per.capsnomper || ' ' || per.capsapepat AS cajero,
              (SELECT string_agg(DISTINCT perMes.capsnomper || ' ' || perMes.capsapepat, ', ')
               FROM apedpro ped
               JOIN aususis usuMes ON ped.fappcodusu = usuMes.pauscodusu
               JOIN aperson perMes ON usuMes.fauscodper = perMes.papscodper
               WHERE ped.fappcodpag = pag.papgcodpag) AS mesero
       FROM apagped pag
       JOIN amesloc mes ON pag.fapgcodmes = mes.pamlcodmes
       LEFT JOIN aususis usu ON pag.fapgcodcaj = usu.pauscodusu
       LEFT JOIN aperson per ON usu.fauscodper = per.papscodper
       WHERE pag.papgcodpag = $1`,
      [codPago]
    );
    if (cobro.length === 0) return null;

    // Si el mismo producto se pidió en varios pedidos de la mesa, sale en UNA línea
    const productos = await apagped.listar(
      `SELECT pro.capdnompro, SUM(det.cadpcandet) AS cantidad, pro.capdpreven
       FROM adetped det
       JOIN apedpro ped ON det.fadpcodped = ped.pappcodped
       JOIN aproduc pro ON det.fadpcodpro = pro.papdcodpro
       WHERE ped.fappcodpag = $1 AND det.cadpestdet = true
       GROUP BY pro.capdnompro, pro.capdpreven
       ORDER BY pro.capdnompro`,
      [codPago]
    );

    return { ...cobro[0], productos };
  }

  // Corrige el método, el monto recibido y el descuento de un cobro (HU14).
  // El subtotal (lo consumido) NUNCA cambia: total = subtotal - descuento.
  // Devuelve true solo si de verdad cambió.
  static async corregir(codPago, { metodo, recibido, cambio, descuento, motivo, total }) {
    try {
      const resultado = await pool.query(
        `UPDATE apagped SET capgmetpag = $2, capgmonrec = $3, capgcambio = $4,
                            capgdescue = $5, capgmotdes = $6, capgmontot = $7
         WHERE papgcodpag = $1`,
        [codPago, metodo, recibido, cambio, descuento, motivo, total]
      );
      return resultado.rowCount > 0;
    } catch (error) {
      console.error("Error al corregir el cobro:", error);
      return false;
    }
  }

  // Subtotal (lo consumido, antes del descuento) de un cobro, para validar la corrección.
  // null si el cobro no existe.
  static async subtotalDelCobro(codPago) {
    const filas = await apagped.listar(
      `SELECT COALESCE(capgsubtot, capgmontot) AS subtotal FROM apagped WHERE papgcodpag = $1`,
      [codPago]
    );
    return filas.length > 0 ? Number(filas[0].subtotal) : null;
  }
}

export default apagped;

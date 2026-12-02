import pool from "../config/db.js";
import { UNIR_CLIENTE_Y_REPARTIDOR, TITULO_PEDIDO, NOMBRE_REPARTIDOR } from "./sqlComun.js";

class apedpro {
  constructor() {
    const ahora = new Date();
    this.pappcodped = "";
    this.cappcanper = 0;
    this.capptipped = "LOCAL";
    this.cappactcoc = null;
    this.cappactbar = null;
    this.cappfecped = ahora.toLocaleDateString("sv");
    this.capphorped = ahora.toLocaleTimeString("es-ES", { hour12: false });
    this.cappestcoc = "ESPERA";
    this.cappestbar = "ESPERA";
    this.capptotpag = 0;
    this.fappcodusu = null;
    this.fappcodrep = null;
    this.fappcodmes = null;
    this.fappcodcli = null;
    this.fappcodcoc = null;
    this.fappcodbar = null;
    this.fappcodcaj = null;
  }

  // =================================================================
  // MÉTODOS AUXILIARES (los usan todos los métodos de abajo)
  // =================================================================

  // Devuelve TODAS las filas de una consulta, o [] si no hay o hay error
  static async listar(sql, parametros = []) {
    try {
      const resultado = await pool.query(sql, parametros);
      return resultado.rows;
    } catch (error) {
      console.error("Error al consultar pedidos:", error);
      return [];
    }
  }

  // Devuelve SOLO la primera fila de una consulta, o [] si no hay o hay error
  static async unaFila(sql, parametros = []) {
    try {
      const resultado = await pool.query(sql, parametros);
      return resultado.rows[0] || [];
    } catch (error) {
      console.error("Error al consultar el pedido:", error);
      return [];
    }
  }

  // Ejecuta un UPDATE y devuelve true SOLO si realmente cambió una fila.
  // Así, un doble clic o dos cocineros a la vez no producen "falsos éxitos".
  static async cambiarEstado(sql, parametros) {
    try {
      const resultado = await pool.query(sql, parametros);
      return resultado.rowCount > 0;
    } catch (error) {
      console.error("Error al cambiar el estado del pedido:", error);
      return false;
    }
  }

  // =================================================================
  // LISTAS DE PEDIDOS POR ESTADO
  // =================================================================

  // ---------- COCINA ----------
  static async pedidosCocinaEnEspera() {
    return await apedpro.listar(
      `SELECT pappcodped FROM apedpro
       WHERE cappestcoc = 'ESPERA' AND cappactcoc = true
       ORDER BY cappfecped ASC, capphorped ASC`
    );
  }

  static async pedidosCocinaEnPreparacion() {
    return await apedpro.listar(
      `SELECT pappcodped, cappfecped, capphorped FROM apedpro
       WHERE cappestcoc = 'EN_PREPARACION' AND cappactcoc = true
       ORDER BY cappfecped ASC, capphorped ASC`
    );
  }

  // LISTOS + los ENTREGADOS de hoy (se quedan en la lista, pero ya sin botón de volver)
  static async pedidosCocinaListo() {
    return await apedpro.listar(
      `SELECT pappcodped, cappfecped, capphorped, cappestcoc AS estado FROM apedpro
       WHERE cappactcoc = true
         AND (cappestcoc = 'LISTO' OR (cappestcoc = 'ENTREGADO' AND cappfecped = CURRENT_DATE))
       ORDER BY cappestcoc = 'ENTREGADO', cappfecped ASC, capphorped ASC`
    );
  }

  // Pedidos de cocina listos de UN mesero
  // (también trae los ENTREGADOS de hoy, igual que la lista de arriba)
  static async pedidosCocinaListoMes(idMesero) {
    return await apedpro.listar(
      `SELECT pappcodped, cappfecped, capphorped, cappestcoc AS estado FROM apedpro
       WHERE cappactcoc = true AND fappcodusu = $1
         AND (cappestcoc = 'LISTO' OR (cappestcoc = 'ENTREGADO' AND cappfecped = CURRENT_DATE))
       ORDER BY cappestcoc = 'ENTREGADO', cappfecped ASC, capphorped ASC`,
      [idMesero]
    );
  }

  // ---------- BAR ----------
  static async pedidosBarEnEspera() {
    return await apedpro.listar(
      `SELECT pappcodped FROM apedpro
       WHERE cappestbar = 'ESPERA' AND cappactbar = true
       ORDER BY cappfecped ASC, capphorped ASC`
    );
  }

  static async pedidosBarEnPreparacion() {
    return await apedpro.listar(
      `SELECT pappcodped, cappfecped, capphorped FROM apedpro
       WHERE cappestbar = 'EN_PREPARACION' AND cappactbar = true
       ORDER BY cappfecped ASC, capphorped ASC`
    );
  }

  // LISTOS + los ENTREGADOS de hoy (se quedan en la lista, pero ya sin botón de volver)
  static async pedidosBarListo() {
    return await apedpro.listar(
      `SELECT pappcodped, cappfecped, capphorped, cappestbar AS estado FROM apedpro
       WHERE cappactbar = true
         AND (cappestbar = 'LISTO' OR (cappestbar = 'ENTREGADO' AND cappfecped = CURRENT_DATE))
       ORDER BY cappestbar = 'ENTREGADO', cappfecped ASC, capphorped ASC`
    );
  }

  // Pedidos de bar listos de UN mesero
  // (también trae los ENTREGADOS de hoy, igual que la lista de arriba)
  static async pedidosBarListoMes(idMesero) {
    return await apedpro.listar(
      `SELECT pappcodped, cappfecped, capphorped, cappestbar AS estado FROM apedpro
       WHERE cappactbar = true AND fappcodusu = $1
         AND (cappestbar = 'LISTO' OR (cappestbar = 'ENTREGADO' AND cappfecped = CURRENT_DATE))
       ORDER BY cappestbar = 'ENTREGADO', cappfecped ASC, capphorped ASC`,
      [idMesero]
    );
  }

  // ---------- CANCELAR (vista del mesero) ----------
  // Pedidos del mesero que todavía se pueden cancelar
  static async pedidoConMesaParaCancelar(idMesero) {
    return await apedpro.listar(
      `SELECT (${TITULO_PEDIDO}) AS camlnummes, mes.pamlcodmes, ped.pappcodped,
              ped.cappactcoc, ped.cappactbar, ped.cappestcoc, ped.cappestbar
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       LEFT JOIN aclient cli ON ped.fappcodcli = cli.pacecodcli
       WHERE ped.fappcodusu = $1
         AND (
              (ped.cappestcoc = 'ESPERA' AND ped.cappestbar = 'ESPERA')
           OR (ped.cappestcoc IS NULL AND ped.cappestbar = 'ESPERA')
           OR (ped.cappestcoc = 'ESPERA' AND ped.cappestbar IS NULL)
           OR (ped.cappestcoc = 'ESPERA' AND ped.cappestbar = 'EN_PREPARACION')
           OR (ped.cappestcoc = 'EN_PREPARACION' AND ped.cappestbar = 'ESPERA')
         )
         AND (ped.cappactcoc = true OR ped.cappactbar = true)
       ORDER BY ped.cappfecped ASC, ped.capphorped ASC`,
      [idMesero]
    );
  }

  // =================================================================
  // CABECERAS DE PEDIDO (mesa, mesero, hora...) PARA LAS TARJETAS
  // =================================================================

  // Cabeceras de pedido. Todas devuelven lo mismo:
  //   camlnummes = título ("5", "PARA LLEVAR - JUAN" o "DELIVERY - JUAN"), tipo y repartidor.
  //
  // Cabecera con el nombre del MESERO que hizo el pedido.
  // La usan cocina, bar y también Mesero.js al guardar un pedido.
  static async datosPedidosCocCabezera(codigoPedido) {
    return await apedpro.unaFila(
      `SELECT ped.cappcanper, (${TITULO_PEDIDO}) AS camlnummes, ped.cappfecped, ped.pappcodped,
              per.capsnomper, per.capsapepat, ped.capphorped,
              ped.capptipped AS tipo, ${NOMBRE_REPARTIDOR} AS repartidor
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       JOIN aususis usu ON ped.fappcodusu = usu.pauscodusu
       JOIN aperson per ON usu.fauscodper = per.papscodper
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       WHERE ped.pappcodped = $1`,
      [codigoPedido]
    );
  }

  // Igual, pero solo si la parte de bar está activa
  static async datosPedidosBarCabezera(codigoPedido) {
    return await apedpro.unaFila(
      `SELECT ped.cappcanper, (${TITULO_PEDIDO}) AS camlnummes, ped.cappfecped, ped.pappcodped,
              per.capsnomper, per.capsapepat, ped.capphorped,
              ped.capptipped AS tipo, ${NOMBRE_REPARTIDOR} AS repartidor
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       JOIN aususis usu ON ped.fappcodusu = usu.pauscodusu
       JOIN aperson per ON usu.fauscodper = per.papscodper
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       WHERE ped.pappcodped = $1
         AND ped.cappactbar = true`,
      [codigoPedido]
    );
  }

  // Cabecera con el nombre del COCINERO (para la vista del mesero)
  static async datosPedidosCocCabezeraMes(codigoPedido) {
    return await apedpro.unaFila(
      `SELECT ped.cappcanper, (${TITULO_PEDIDO}) AS camlnummes, ped.cappfecped, ped.pappcodped,
              per.capsnomper, per.capsapepat, ped.capphorped,
              ped.capptipped AS tipo, ${NOMBRE_REPARTIDOR} AS repartidor
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       JOIN aususis usu ON ped.fappcodcoc = usu.pauscodusu
       JOIN aperson per ON usu.fauscodper = per.papscodper
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       WHERE ped.pappcodped = $1
         AND ped.cappactcoc = true`,
      [codigoPedido]
    );
  }

  // Cabecera con el nombre del BARTENDER (para la vista del mesero)
  static async datosPedidosBarCabezeraMes(codigoPedido) {
    return await apedpro.unaFila(
      `SELECT ped.cappcanper, (${TITULO_PEDIDO}) AS camlnummes, ped.cappfecped, ped.pappcodped,
              per.capsnomper, per.capsapepat, ped.capphorped,
              ped.capptipped AS tipo, ${NOMBRE_REPARTIDOR} AS repartidor
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       JOIN aususis usu ON ped.fappcodbar = usu.pauscodusu
       JOIN aperson per ON usu.fauscodper = per.papscodper
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       WHERE ped.pappcodped = $1
         AND ped.cappactbar = true`,
      [codigoPedido]
    );
  }

  // Devuelve { fappcodusu } del mesero que hizo el pedido, o null si no existe
  static async meseroHizoPedido(idPedido) {
    try {
      const resultado = await pool.query(
        `SELECT fappcodusu FROM apedpro WHERE pappcodped = $1`,
        [idPedido]
      );
      return resultado.rows[0] || null;
    } catch (error) {
      console.error("Error al obtener el mesero del pedido:", error);
      return null;
    }
  }

  // Cantidad de pedidos LISTOS (cocina + bar) de un mesero, para el contador
  static async cantPedidosListos(idMesero) {
    try {
      const resultado = await pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE cappestbar = 'LISTO') +
           COUNT(*) FILTER (WHERE cappestcoc = 'LISTO') AS total
         FROM apedpro
         WHERE fappcodusu = $1`,
        [idMesero]
      );
      return Number(resultado.rows[0].total);
    } catch (error) {
      console.error("Error al consultar la cantidad de pedidos listos:", error);
      return 0; // 0 en vez de false, para que la vista no muestre "false"
    }
  }
  // Último pedido ACTIVO de una mesa que pertenece a ESTE mesero.
  // Devuelve la fila o null si no hay ninguno (o si hubo error).
  static async datosPedido(idMesa, idMesero) {
    try {
      const resultado = await pool.query(
        `SELECT pappcodped, cappcanper, fappcodmes,
                cappactcoc, cappestcoc, cappactbar, cappestbar
         FROM apedpro
         WHERE fappcodmes = $1
           AND fappcodusu = $2
           AND (cappactcoc = true OR cappactbar = true)
           AND fappcodcaj IS NULL
         ORDER BY pappcodped DESC
         LIMIT 1`,
        [idMesa, idMesero]
      );
      return resultado.rows[0] || null;
    } catch (error) {
      console.error("Error al consultar el pedido de la mesa:", error);
      return null;
    }
  }

  // Datos de un pedido DELIVERY para armar el WhatsApp del repartidor.
  // Devuelve {} si el pedido no existe.
  static async datosDelivery(idPedido) {
    return await apedpro.unaFila(
      `SELECT ped.capptipped AS tipo, ped.cappdirent AS direccion, ped.capptotpag AS total,
              ped.cappactcoc, ped.cappestcoc, ped.cappactbar, ped.cappestbar,
              cli.cacerazsoc AS cliente, cli.cacetelcli AS "telCliente",
              ${NOMBRE_REPARTIDOR} AS repartidor, perRep.capsnumcel AS "celRepartidor",
              perMes.capsnomper || ' ' || perMes.capsapepat AS mesero
       FROM apedpro ped
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       LEFT JOIN aususis usuMes ON ped.fappcodusu = usuMes.pauscodusu
       LEFT JOIN aperson perMes ON usuMes.fauscodper = perMes.papscodper
       WHERE ped.pappcodped = $1`,
      [idPedido]
    );
  }

  // Historial de UN mesero en un día (fecha "YYYY-MM-DD"), del más nuevo al más viejo.
  // Trae también QUIÉN atendió: mesero, cocinero y bartender (LEFT JOIN porque
  // el cocinero/bartender puede no existir todavía o el pedido no tener esa parte).
  static async historialMesero(idMesero, fecha) {
    return await apedpro.listar(
      `SELECT ped.pappcodped, (${TITULO_PEDIDO}) AS camlnummes, ped.capphorped, ped.cappcanper, ped.capptotpag,
              ped.capptipped AS tipo, ${NOMBRE_REPARTIDOR} AS repartidor,
              ped.cappactcoc, ped.cappestcoc, ped.cappactbar, ped.cappestbar, ped.fappcodcaj,
              perMes.capsnomper || ' ' || perMes.capsapepat AS mesero,
              perCoc.capsnomper || ' ' || perCoc.capsapepat AS cocinero,
              perBar.capsnomper || ' ' || perBar.capsapepat AS bartender
       FROM apedpro ped
       JOIN amesloc mes ON ped.fappcodmes = mes.pamlcodmes
       ${UNIR_CLIENTE_Y_REPARTIDOR}
       LEFT JOIN aususis usuMes ON ped.fappcodusu = usuMes.pauscodusu
       LEFT JOIN aperson perMes ON usuMes.fauscodper = perMes.papscodper
       LEFT JOIN aususis usuCoc ON ped.fappcodcoc = usuCoc.pauscodusu
       LEFT JOIN aperson perCoc ON usuCoc.fauscodper = perCoc.papscodper
       LEFT JOIN aususis usuBar ON ped.fappcodbar = usuBar.pauscodusu
       LEFT JOIN aperson perBar ON usuBar.fauscodper = perBar.papscodper
       WHERE ped.fappcodusu = $1 AND ped.cappfecped::date = $2::date
       ORDER BY ped.pappcodped DESC`,
      [idMesero, fecha]
    );
  }

  // ---------- ENTREGADO (lo marca el mesero) ----------
  // LISTO -> ENTREGADO. Solo el mesero dueño del pedido.
  // Después de esto cocina/bar ya NO puede devolverlo a preparación,
  // porque volverAPreparacion... solo funciona si el estado es 'LISTO'.
  static async marcarEntregadoCocina(idPedido, idMesero) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro SET cappestcoc = 'ENTREGADO'
       WHERE pappcodped = $1 AND fappcodusu = $2
         AND cappestcoc = 'LISTO' AND cappactcoc = true`,
      [idPedido, idMesero]
    );
  }

  static async marcarEntregadoBar(idPedido, idMesero) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro SET cappestbar = 'ENTREGADO'
       WHERE pappcodped = $1 AND fappcodusu = $2
         AND cappestbar = 'LISTO' AND cappactbar = true`,
      [idPedido, idMesero]
    );
  }

  // =================================================================
  // CAMBIOS DE ESTADO (Cocina y Bar)
  // Todos devuelven true SOLO si de verdad cambió una fila.
  // =================================================================

  // ---------- BAR ----------

  // ESPERA -> EN_PREPARACION (queda asignado al bartender)
  static async actualizarAPreparacionBar(idPedido, idBartender) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestbar = 'EN_PREPARACION', fappcodbar = $2
       WHERE pappcodped = $1
         AND cappestbar = 'ESPERA'
         AND cappactbar = true
         AND fappcodbar IS NULL`,
      [idPedido, idBartender]
    );
  }

  // EN_PREPARACION -> ESPERA (se libera al bartender)
  static async volverAEsperaBar(idPedido) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestbar = 'ESPERA', fappcodbar = NULL
       WHERE pappcodped = $1
         AND cappestbar = 'EN_PREPARACION'
         AND cappactbar = true`,
      [idPedido]
    );
  }

  // LISTO -> EN_PREPARACION
  static async volverAPreparacionBar(idPedido) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestbar = 'EN_PREPARACION'
       WHERE pappcodped = $1
         AND cappestbar = 'LISTO'
         AND cappactbar = true`,
      [idPedido]
    );
  }

  // EN_PREPARACION -> LISTO
  static async actualizarAListoBar(idPedido) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestbar = 'LISTO'
       WHERE pappcodped = $1
         AND cappestbar = 'EN_PREPARACION'
         AND cappactbar = true`,
      [idPedido]
    );
  }

  // ---------- COCINA ----------

  // ESPERA -> EN_PREPARACION (queda asignado al cocinero)
  static async actualizarAPreparacionCocina(idPedido, idCocinero) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestcoc = 'EN_PREPARACION', fappcodcoc = $2
       WHERE pappcodped = $1
         AND cappestcoc = 'ESPERA'
         AND cappactcoc = true
         AND fappcodcoc IS NULL`,
      [idPedido, idCocinero]
    );
  }

  // EN_PREPARACION -> ESPERA (se libera al cocinero)
  static async volverAEsperaCocina(idPedido) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestcoc = 'ESPERA', fappcodcoc = NULL
       WHERE pappcodped = $1
         AND cappestcoc = 'EN_PREPARACION'
         AND cappactcoc = true`,
      [idPedido]
    );
  }

  // LISTO -> EN_PREPARACION
  static async volverAPreparacionCocina(idPedido) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestcoc = 'EN_PREPARACION'
       WHERE pappcodped = $1
         AND cappestcoc = 'LISTO'
         AND cappactcoc = true`,
      [idPedido]
    );
  }

  // EN_PREPARACION -> LISTO
  static async actualizarAListoCocina(idPedido) {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestcoc = 'LISTO'
       WHERE pappcodped = $1
         AND cappestcoc = 'EN_PREPARACION'
         AND cappactcoc = true`,
      [idPedido]
    );
  }

  // =================================================================
  // MÉTODOS DE INSTANCIA (CRUD básico)
  // Hoy ninguna ruta los usa: el pedido se guarda desde
  // Services/guardarPedido.js. Se dejan por si los necesitas después.
  // =================================================================

  async verificarExistencia() {
    try {
      const resultado = await pool.query(
        `SELECT 1 FROM apedpro WHERE pappcodped = $1 LIMIT 1`,
        [this.pappcodped]
      );
      return resultado.rowCount > 0;
    } catch (error) {
      console.error("Error al verificar existencia en apedpro:", error);
      return false;
    }
  }

  async grabar() {
    try {
      if (await this.verificarExistencia()) {
        return false;
      }

      const sql = `
        INSERT INTO apedpro (
          pappcodped, cappcanper, capptipped, cappfecped, capphorped,
          cappestcoc, cappestbar, capptotpag, fappcodusu, fappcodrep,
          fappcodmes, fappcodcli, fappcodcoc, fappcodbar, fappcodcaj
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
        )
      `;

      await pool.query(sql, [
        this.pappcodped,
        this.cappcanper,
        this.capptipped,
        this.cappfecped,
        this.capphorped,
        this.cappestcoc,
        this.cappestbar,
        this.capptotpag,
        this.fappcodusu,
        this.fappcodrep,
        this.fappcodmes,
        this.fappcodcli,
        this.fappcodcoc,
        this.fappcodbar,
        this.fappcodcaj
      ]);
      return true;
    } catch (error) {
      console.error("Error al grabar un nuevo pedido:", error);
      return false;
    }
  }

  async obtenerDatos(where = "") {
    try {
      let sql = `
        SELECT
          cappcanper, capptipped, cappfecped, capphorped,
          cappestcoc, cappestbar, capptotpag, fappcodusu,
          fappcodrep, fappcodmes, fappcodcli, fappcodcoc,
          fappcodbar, fappcodcaj
        FROM apedpro
        WHERE pappcodped = $1
      `;

      if (where !== "") {
        sql += ` ${where}`;
      }

      const resultado = await pool.query(sql, [this.pappcodped]);

      if (resultado.rowCount > 0) {
        const row = resultado.rows[0];
        this.cappcanper = row.cappcanper;
        this.capptipped = row.capptipped;
        this.cappfecped = row.cappfecped;
        this.capphorped = row.capphorped;
        this.cappestcoc = row.cappestcoc;
        this.cappestbar = row.cappestbar;
        this.capptotpag = row.capptotpag;
        this.fappcodusu = row.fappcodusu;
        this.fappcodrep = row.fappcodrep;
        this.fappcodmes = row.fappcodmes;
        this.fappcodcli = row.fappcodcli;
        this.fappcodcoc = row.fappcodcoc;
        this.fappcodbar = row.fappcodbar;
        this.fappcodcaj = row.fappcodcaj;
        return true;
      }

      return false;
    } catch (error) {
      console.error("Error al intentar obtener datos del pedido:", error);
      return false;
    }
  }

  async modificar() {
    try {
      const sql = `
        UPDATE apedpro SET
          cappcanper = $1,
          capptipped = $2,
          cappfecped = $3,
          capphorped = $4,
          cappestcoc = $5,
          cappestbar = $6,
          capptotpag = $7,
          fappcodusu = $8,
          fappcodrep = $9,
          fappcodmes = $10,
          fappcodcli = $11,
          fappcodcoc = $12,
          fappcodbar = $13,
          fappcodcaj = $14
        WHERE pappcodped = $15
      `;

      await pool.query(sql, [
        this.cappcanper,
        this.capptipped,
        this.cappfecped,
        this.capphorped,
        this.cappestcoc,
        this.cappestbar,
        this.capptotpag,
        this.fappcodusu,
        this.fappcodrep,
        this.fappcodmes,
        this.fappcodcli,
        this.fappcodcoc,
        this.fappcodbar,
        this.fappcodcaj,
        this.pappcodped
      ]);
      return true;
    } catch (error) {
      console.error("Error al modificar el pedido en la base de datos:", error);
      return false;
    }
  }

  async lista() {
    return await apedpro.listar(
      `SELECT
         pappcodped, cappcanper, capptipped, cappfecped, capphorped,
         cappestcoc, cappestbar, capptotpag, fappcodusu, fappcodrep,
         fappcodmes, fappcodcli, fappcodcoc, fappcodbar, fappcodcaj
       FROM apedpro`
    );
  }

  // Marca el pedido como CANCELADO en cocina y bar
  async eliminar() {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestcoc = 'CANCELADO', cappestbar = 'CANCELADO'
       WHERE pappcodped = $1`,
      [this.pappcodped]
    );
  }

  // Reactiva el pedido (PENDIENTE en cocina y bar)
  async darAlta() {
    return await apedpro.cambiarEstado(
      `UPDATE apedpro
       SET cappestcoc = 'PENDIENTE', cappestbar = 'PENDIENTE'
       WHERE pappcodped = $1`,
      [this.pappcodped]
    );
  }
}

export default apedpro;
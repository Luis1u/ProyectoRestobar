import pool from "../config/db.js";
import { recalcularTotal } from "./guardarPedido.js";

// ---------------------------------------------------------------
// Cancela la parte de COMIDA de un pedido.
// Devuelve { pedido, detalles } si se pudo, o null si no se pudo.
// ---------------------------------------------------------------
async function cancelarComida(client, idPedido, codMesero) {
  // 1. Apagar la comida, SOLO si el pedido es de este mesero y sigue en ESPERA
  const pedido = await client.query(
    `UPDATE apedpro
     SET cappactcoc = false
     WHERE pappcodped = $1
       AND fappcodusu = $2
       AND cappactcoc = true
       AND cappestcoc = 'ESPERA'
     RETURNING fappcodmes, cappactcoc, cappactbar`,
    [idPedido, codMesero]
  );

  // Si no se actualizó nada: no es su pedido, o ya está en preparación
  if (pedido.rowCount === 0) return null;

  // 2. Marcar como cancelados los productos de COMIDA de ese pedido
  //    RETURNING nos da qué productos y cantidades hay que devolver al stock
  const detalles = await client.query(
    `UPDATE adetped
     SET cadpestdet = false
     WHERE fadpcodped = $1
       AND cadpestdet = true
       AND fadpcodpro IN (
         SELECT pro.papdcodpro
         FROM aproduc pro
         JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
         WHERE cat.cacptipcat = 'COMIDA'
       )
     RETURNING fadpcodpro, cadpcandet`,
    [idPedido]
  );

  return { pedido: pedido.rows[0], detalles: detalles.rows };
}

// ---------------------------------------------------------------
// Cancela la parte de BEBIDA (igual que la comida, con otras columnas)
// ---------------------------------------------------------------
async function cancelarBebida(client, idPedido, codMesero) {
  const pedido = await client.query(
    `UPDATE apedpro
     SET cappactbar = false
     WHERE pappcodped = $1
       AND fappcodusu = $2
       AND cappactbar = true
       AND cappestbar = 'ESPERA'
     RETURNING fappcodmes, cappactcoc, cappactbar`,
    [idPedido, codMesero]
  );

  if (pedido.rowCount === 0) return null;

  const detalles = await client.query(
    `UPDATE adetped
     SET cadpestdet = false
     WHERE fadpcodped = $1
       AND cadpestdet = true
       AND fadpcodpro IN (
         SELECT pro.papdcodpro
         FROM aproduc pro
         JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
         WHERE cat.cacptipcat = 'BEBIDA'
       )
     RETURNING fadpcodpro, cadpcandet`,
    [idPedido]
  );

  return { pedido: pedido.rows[0], detalles: detalles.rows };
}

// ---------------------------------------------------------------
// Función principal: tipo puede ser "comida", "bebida" o "ambos"
// ---------------------------------------------------------------
export async function cancelarPedidoTransaccional(idPedido, tipo, codMesero) {
  // Solo aceptamos estos tres valores
  if (tipo !== "comida" && tipo !== "bebida" && tipo !== "ambos") {
    return { success: false, mensaje: "Tipo de cancelación inválido" };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let ultimoPedido = null;     // estado del pedido después de cancelar
    let detallesCancelados = []; // productos a devolver al stock

    // 1. Cancelar comida (si corresponde)
    if (tipo === "comida" || tipo === "ambos") {
      const resultado = await cancelarComida(client, idPedido, codMesero);
      if (resultado === null) {
        await client.query("ROLLBACK");
        return { success: false, mensaje: "El pedido ya está en preparación o no te pertenece" };
      }
      ultimoPedido = resultado.pedido;
      detallesCancelados = detallesCancelados.concat(resultado.detalles);
    }

    // 2. Cancelar bebida (si corresponde)
    if (tipo === "bebida" || tipo === "ambos") {
      const resultado = await cancelarBebida(client, idPedido, codMesero);
      if (resultado === null) {
        await client.query("ROLLBACK"); // deshace también la comida si ya se había cancelado
        return { success: false, mensaje: "El pedido ya está en preparación o no te pertenece" };
      }
      ultimoPedido = resultado.pedido;
      detallesCancelados = detallesCancelados.concat(resultado.detalles);
    }

    // 3. Devolver el stock
    //    Se ordena por código para que dos cancelaciones a la vez no se bloqueen entre sí
    detallesCancelados.sort((a, b) => a.fadpcodpro.localeCompare(b.fadpcodpro));

    const stockActualizado = [];
    for (const detalle of detallesCancelados) {
      const stock = await client.query(
        `UPDATE aproduc
         SET capdstopro = capdstopro + $1
         WHERE papdcodpro = $2
         RETURNING capdstopro`,
        [detalle.cadpcandet, detalle.fadpcodpro]
      );
      stockActualizado.push({
        codigo: detalle.fadpcodpro,
        stock: stock.rows[0].capdstopro
      });
    }

    // 4. ¿Liberar la mesa?
    //    Solo si ya no queda NI comida NI bebida activa (según la base de datos)
    const comidaActiva = ultimoPedido.cappactcoc === true;
    const bebidaActiva = ultimoPedido.cappactbar === true;
    const mesaLibre = !comidaActiva && !bebidaActiva;

    if (mesaLibre) {
      await client.query(
        `UPDATE amesloc SET camlestmes = 'LIBRE' WHERE pamlcodmes = $1`,
        [ultimoPedido.fappcodmes]
      );
    }

    // 5. El total del pedido ahora solo cuenta lo que no se canceló
    await recalcularTotal(client, idPedido);

    await client.query("COMMIT");

    return {
      success: true,
      mesa: ultimoPedido.fappcodmes, // la mesa la da el pedido, no la URL
      mesaLibre: mesaLibre,
      stockActualizado: stockActualizado
    };
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al cancelar pedido:", error);
    return { success: false, mensaje: "Error interno al cancelar el pedido" };
  } finally {
    client.release(); // siempre devolver la conexión al pool
  }
}
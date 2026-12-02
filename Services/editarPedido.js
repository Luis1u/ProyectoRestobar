import pool from "../config/db.js";
import { productosValidos, insertarDetalles, recalcularTotal } from "./guardarPedido.js";

// =================================================================
// EDITAR UN PEDIDO YA REGISTRADO (Mesero) - HU02
//
// Regla principal: el mesero solo puede cambiar la parte del pedido
// que cocina/bar TODAVÍA NO tomó.
//   - COMIDA editable  -> cocina no está activa, o sigue en 'ESPERA'
//   - BEBIDA editable  -> bar no está activo, o sigue en 'ESPERA'
//
// El carrito que llega REEMPLAZA a los productos de las partes editables.
// El stock se ajusta solo por la diferencia (lo que se agregó o quitó).
// =================================================================

// Una sección se puede editar si no existe todavía o si sigue en ESPERA.
// (También la usa Routes/Mesero.js para saber qué mostrar en pantalla)
export function seccionEditable(activa, estado) {
  return activa !== true || estado === "ESPERA";
}

// Qué le pasó a una sección (cocina o bar) después de editar.
// Sirve para saber qué aviso mandar por socket.
function cambioDeSeccion(estabaActiva, quedaActiva) {
  if (estabaActiva && quedaActiva) return "ACTUALIZADO";
  if (!estabaActiva && quedaActiva) return "NUEVO";
  if (estabaActiva && !quedaActiva) return "CANCELADO";
  return null; // no tenía ni tiene productos de ese tipo
}

// Suma cantidades por producto: [{codigo, cantidad}] -> { codigo: total }
function sumarPorProducto(lista) {
  const total = {};
  for (const item of lista) {
    total[item.codigo] = (total[item.codigo] || 0) + Number(item.cantidad);
  }
  return total;
}

export async function editarPedidoTransaccional({ idPedido, productos, nroPersonas, codUsuario }) {
  if (!productosValidos(productos)) {
    return { success: false, tipo: "DATOS_INVALIDOS", mensaje: "El pedido no tiene productos válidos" };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Bloquear la cabecera del pedido (FOR UPDATE).
    //    Si un cocinero intenta tomarlo justo ahora, espera a que terminemos.
    const r = await client.query(
      `SELECT fappcodmes, cappactcoc, cappestcoc, cappactbar, cappestbar
       FROM apedpro
       WHERE pappcodped = $1 AND fappcodusu = $2
         AND (cappactcoc = true OR cappactbar = true)
       FOR UPDATE`,
      [idPedido, codUsuario]
    );
    if (r.rowCount === 0) {
      await client.query("ROLLBACK");
      return { success: false, tipo: "NO_EXISTE", mensaje: "El pedido ya no existe o no te pertenece", url: "/mesero/editarOAgregarPedido" };
    }
    const pedido = r.rows[0];

    const comidaEditable = seccionEditable(pedido.cappactcoc, pedido.cappestcoc);
    const bebidaEditable = seccionEditable(pedido.cappactbar, pedido.cappestbar);
    const tiposEditables = [];
    if (comidaEditable) tiposEditables.push("COMIDA");
    if (bebidaEditable) tiposEditables.push("BEBIDA");

    // 2. Revisar que todos los productos del carrito sean de una parte editable
    const tipos = await client.query(
      `SELECT pro.papdcodpro, cat.cacptipcat
       FROM aproduc pro JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
       WHERE pro.papdcodpro = ANY($1)`,
      [productos.map((p) => p.codigo)]
    );
    const tipoDe = {};
    tipos.rows.forEach((t) => (tipoDe[t.papdcodpro] = t.cacptipcat));

    const noEditables = productos.filter((p) => !tiposEditables.includes(tipoDe[p.codigo]));
    if (noEditables.length > 0) {
      await client.query("ROLLBACK");
      return {
        success: false,
        tipo: "YA_TOMADO",
        mensaje: "Cocina o bar ya tomó una parte del pedido. Se recargará con lo que todavía puedes cambiar."
      };
    }

    // 3. Productos que el pedido tiene AHORA en las partes editables
    const anteriores = await client.query(
      `SELECT det.fadpcodpro AS codigo, det.cadpcandet AS cantidad
       FROM adetped det
       JOIN aproduc pro ON det.fadpcodpro = pro.papdcodpro
       JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
       WHERE det.fadpcodped = $1 AND det.cadpestdet = true
         AND cat.cacptipcat = ANY($2)`,
      [idPedido, tiposEditables]
    );
    const cantidadAntes = sumarPorProducto(anteriores.rows);
    const cantidadAhora = sumarPorProducto(
      productos.map((p) => ({ codigo: p.codigo, cantidad: p.cantidadCompra }))
    );

    // 4. Ajustar stock SOLO por la diferencia (ordenado para evitar bloqueos)
    const codigos = [...new Set([...Object.keys(cantidadAntes), ...Object.keys(cantidadAhora)])].sort();
    const faltantes = [];
    const stockActualizado = [];

    for (const codigo of codigos) {
      const antes = cantidadAntes[codigo] || 0;
      const ahora = cantidadAhora[codigo] || 0;
      const diferencia = ahora - antes; // > 0 pidió más, < 0 devolvió
      if (diferencia === 0) continue;

      if (diferencia > 0) {
        const s = await client.query(
          `UPDATE aproduc SET capdstopro = capdstopro - $2
           WHERE papdcodpro = $1 AND capdstopro >= $2 AND capdestpro = true
           RETURNING capdstopro`,
          [codigo, diferencia]
        );
        if (s.rowCount === 0) {
          const actual = await client.query(
            `SELECT capdnompro, capdstopro FROM aproduc WHERE papdcodpro = $1`,
            [codigo]
          );
          faltantes.push({
            codigo,
            nombre: actual.rows[0]?.capdnompro ?? codigo,
            pedido: ahora,
            // lo que puede tener como máximo = stock libre + lo que ya tenía reservado
            disponible: Number(actual.rows[0]?.capdstopro ?? 0) + antes
          });
          continue;
        }
        stockActualizado.push({ codigo, stock: s.rows[0].capdstopro });
      } else {
        const s = await client.query(
          `UPDATE aproduc SET capdstopro = capdstopro + $2
           WHERE papdcodpro = $1
           RETURNING capdstopro`,
          [codigo, -diferencia]
        );
        stockActualizado.push({ codigo, stock: s.rows[0].capdstopro });
      }
    }

    if (faltantes.length > 0) {
      await client.query("ROLLBACK");
      return {
        success: false,
        tipo: "SIN_STOCK",
        mensaje: "Algunos productos ya no tienen stock suficiente",
        faltantes
      };
    }

    // 5. Reemplazar el detalle: se "apagan" las filas viejas (quedan como historial)
    //    y se insertan las nuevas
    await client.query(
      `UPDATE adetped SET cadpestdet = false
       WHERE fadpcodped = $1 AND cadpestdet = true
         AND fadpcodpro IN (
           SELECT pro.papdcodpro
           FROM aproduc pro JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
           WHERE cat.cacptipcat = ANY($2)
         )`,
      [idPedido, tiposEditables]
    );
    await insertarDetalles(client, idPedido, productos);

    // 6. Actualizar la cabecera: qué secciones quedan activas
    const hayComida = productos.some((p) => tipoDe[p.codigo] === "COMIDA");
    const hayBebida = productos.some((p) => tipoDe[p.codigo] === "BEBIDA");

    const comidaAntes = pedido.cappactcoc === true;
    const bebidaAntes = pedido.cappactbar === true;

    // Si la parte no era editable se deja tal cual estaba
    const comidaActiva = comidaEditable ? hayComida : comidaAntes;
    const bebidaActiva = bebidaEditable ? hayBebida : bebidaAntes;

    // Columnas "activa": true si quedan productos; false si se vaciaron;
    // y si nunca tuvo productos de ese tipo se deja como estaba (null).
    await client.query(
      `UPDATE apedpro SET
         cappactcoc = $2,
         cappestcoc = $3,
         cappactbar = $4,
         cappestbar = $5,
         cappcanper = $6
       WHERE pappcodped = $1`,
      [
        idPedido,
        comidaActiva ? true : (comidaAntes ? false : pedido.cappactcoc),
        comidaEditable && hayComida ? "ESPERA" : pedido.cappestcoc,
        bebidaActiva ? true : (bebidaAntes ? false : pedido.cappactbar),
        bebidaEditable && hayBebida ? "ESPERA" : pedido.cappestbar,
        nroPersonas
      ]
    );
    await recalcularTotal(client, idPedido);

    await client.query("COMMIT");

    return {
      success: true,
      codPedido: idPedido,
      stockActualizado,
      // "NUEVO" | "ACTUALIZADO" | "CANCELADO" | null  -> qué avisar a cocina/bar
      cambioCocina: comidaEditable ? cambioDeSeccion(comidaAntes, hayComida) : null,
      cambioBar: bebidaEditable ? cambioDeSeccion(bebidaAntes, hayBebida) : null
    };
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al editar pedido:", error);
    return { success: false, tipo: "ERROR", mensaje: "Error interno al editar el pedido" };
  } finally {
    client.release();
  }
}

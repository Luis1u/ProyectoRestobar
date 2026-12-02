import pool from "../config/db.js";
import { TIPO_LOCAL, TIPO_LLEVAR, TIPO_DELIVERY, mesaDelTipo } from "./formato.js";

// =================================================================
// FUNCIONES DE APOYO (también las usa Services/editarPedido.js)
// =================================================================

// Genera el siguiente código correlativo, ej: "apedpro-00000000012".
// Es atómico: incrementa y devuelve en una sola sentencia.
export async function siguienteCorrelativo(client, tipo) {
  const r = await client.query(
    `UPDATE xnumcor SET cxncnumcor = cxncnumcor + 1
     WHERE pxnctipcor = $1 RETURNING cxncnumcor`,
    [tipo]
  );
  if (r.rowCount === 0) {
    const ins = await client.query(
      `INSERT INTO xnumcor (cxncnumcor, pxnctipcor) VALUES (1, $1)
       RETURNING cxncnumcor`,
      [tipo]
    );
    return `${tipo}-${String(ins.rows[0].cxncnumcor).padStart(11, "0")}`;
  }
  return `${tipo}-${String(r.rows[0].cxncnumcor).padStart(11, "0")}`;
}

// true si la lista de productos que manda el navegador tiene sentido:
// al menos un producto y todas las cantidades son enteros mayores a 0.
export function productosValidos(productos) {
  return (
    Array.isArray(productos) &&
    productos.length > 0 &&
    productos.every((p) => p.codigo && Number.isInteger(Number(p.cantidadCompra)) && Number(p.cantidadCompra) > 0)
  );
}

// Calcula el total del pedido EN EL SERVIDOR (precio real de la BD x cantidad)
// y lo guarda en la cabecera. Así nadie puede mandar un total falso.
export async function recalcularTotal(client, codPedido) {
  await client.query(
    `UPDATE apedpro SET capptotpag = (
       SELECT COALESCE(SUM(det.cadpcandet * pro.capdpreven), 0)
       FROM adetped det
       JOIN aproduc pro ON det.fadpcodpro = pro.papdcodpro
       WHERE det.fadpcodped = $1 AND det.cadpestdet = true
     )
     WHERE pappcodped = $1`,
    [codPedido]
  );
}

// Inserta las filas del detalle (adetped) de un pedido
export async function insertarDetalles(client, codPedido, productos) {
  for (const item of productos) {
    const codDet = await siguienteCorrelativo(client, "adetped");
    await client.query(
      `INSERT INTO adetped (padpcoddet, cadpnotdet, cadpcandet, fadpcodpro, fadpcodped)
       VALUES ($1,$2,$3,$4,$5)`,
      [codDet, item.nota ?? "", item.cantidadCompra, item.codigo, codPedido]
    );
  }
}

// Revisa los datos propios de un pedido PARA LLEVAR o DELIVERY y devuelve
// { cliente, repartidor, direccion } listos para guardar. Si algo no está bien devuelve
// { error: "mensaje" }.
//   - para llevar: necesita un cliente activo
//   - delivery:    cliente activo + repartidor activo + dirección de entrega
async function validarPedidoSinMesa(client, datosMesa) {
  const cliente = await client.query(
    `SELECT pacecodcli, cacedircli FROM aclient WHERE pacecodcli = $1 AND caceestcli = true`,
    [datosMesa.codCliente]
  );
  if (cliente.rowCount === 0) return { error: "Elige un cliente registrado" };

  if (datosMesa.tipo !== TIPO_DELIVERY) {
    return { cliente: datosMesa.codCliente, repartidor: null, direccion: null };
  }

  const repartidor = await client.query(
    `SELECT 1 FROM arepart WHERE parpcodrep = $1 AND carpestrep = true`,
    [datosMesa.codRepartidor]
  );
  if (repartidor.rowCount === 0) return { error: "Elige un repartidor activo" };

  // Si no escribieron otra dirección se usa la que tiene el cliente guardada
  const direccion = String(datosMesa.direccion || "").trim().toUpperCase() || cliente.rows[0].cacedircli;
  if (!direccion) return { error: "Escribe la dirección de entrega" };

  return { cliente: datosMesa.codCliente, repartidor: datosMesa.codRepartidor, direccion };
}

// Reserva la mesa para el pedido.
// - Pedido normal: la mesa debe estar LIBRE y pasa a OCUPADO (solo uno gana).
// - Agregar pedido: la mesa ya está OCUPADA y debe tener un pedido activo
//   de ESTE mesero (cocina y bar ya tomaron el anterior).
async function tomarMesa(client, datosMesa, codUsuario) {
  if (datosMesa.agregar) {
    const r = await client.query(
      `SELECT 1 FROM amesloc mes
       WHERE mes.pamlcodmes = $1 AND mes.camlestmes = 'OCUPADO' AND mes.camlactmes = true
         AND EXISTS (
           SELECT 1 FROM apedpro ped
           WHERE ped.fappcodmes = mes.pamlcodmes AND ped.fappcodusu = $2
             AND (ped.cappactcoc = true OR ped.cappactbar = true)
         )`,
      [datosMesa.codMesa, codUsuario]
    );
    return r.rowCount > 0;
  }

  const r = await client.query(
    `UPDATE amesloc SET camlestmes = 'OCUPADO'
     WHERE pamlcodmes = $1 AND camlestmes = 'LIBRE' AND camlactmes = true
     RETURNING pamlcodmes`,
    [datosMesa.codMesa]
  );
  return r.rowCount > 0;
}

// =================================================================
// GUARDAR UN PEDIDO NUEVO (todo en UNA transacción)
// =================================================================
//
// datosMesa.tipo puede ser:
//   LOCAL (por defecto)  -> pedido de mesa: { codMesa, nroPersonas }
//   LLEVAR               -> { codCliente }
//   DELIVERY             -> { codCliente, codRepartidor, direccion }  (lo crea el administrador)
// Los pedidos LLEVAR y DELIVERY no usan mesa: se guardan en una "mesa especial".
export async function guardarPedidoTransaccional({ productos, datosMesa, codUsuario }) {
  if (!productosValidos(productos)) {
    return { success: false, tipo: "DATOS_INVALIDOS", mensaje: "El pedido no tiene productos válidos" };
  }

  const tipoPedido = [TIPO_LLEVAR, TIPO_DELIVERY].includes(datosMesa.tipo) ? datosMesa.tipo : TIPO_LOCAL;
  const esDeMesa = tipoPedido === TIPO_LOCAL;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Pedido de mesa: tomar la mesa.  Para llevar / delivery: validar cliente (y repartidor)
    let sinMesa = null;
    if (esDeMesa) {
      if (!(await tomarMesa(client, datosMesa, codUsuario))) {
        await client.query("ROLLBACK");
        return {
          success: false,
          tipo: "MESA_OCUPADA",
          mensaje: datosMesa.agregar ? "La mesa ya no tiene un pedido tuyo activo" : "La mesa ya cuenta con un pedido",
          url: "/mesero/nuevoPedido"
        };
      }
    } else {
      sinMesa = await validarPedidoSinMesa(client, datosMesa);
      if (sinMesa.error) {
        await client.query("ROLLBACK");
        return { success: false, tipo: "DATOS_INVALIDOS", mensaje: sinMesa.error };
      }
    }

    // 2. Descontar stock de forma atómica (ordenado por código para evitar deadlocks)
    const ordenados = [...productos].sort((a, b) => String(a.codigo).localeCompare(String(b.codigo)));
    const faltantes = [];
    const stockActualizado = []; // stock que quedó de cada producto (para avisar a los demás meseros)

    for (const item of ordenados) {
      const r = await client.query(
        `UPDATE aproduc SET capdstopro = capdstopro - $2
         WHERE papdcodpro = $1 AND capdstopro >= $2 AND capdestpro = true
         RETURNING capdstopro`,
        [item.codigo, item.cantidadCompra]
      );
      if (r.rowCount === 0) {
        const actual = await client.query(
          `SELECT capdnompro, capdstopro FROM aproduc WHERE papdcodpro = $1`,
          [item.codigo]
        );
        faltantes.push({
          codigo: item.codigo,
          nombre: actual.rows[0]?.capdnompro ?? item.nombre,
          pedido: item.cantidadCompra,
          disponible: actual.rows[0]?.capdstopro ?? 0
        });
      } else {
        stockActualizado.push({ codigo: item.codigo, stock: r.rows[0].capdstopro });
      }
    }

    // Si algo no alcanzó: deshacer TODO (mesa y stock incluidos)
    if (faltantes.length > 0) {
      await client.query("ROLLBACK");
      return {
        success: false,
        tipo: "SIN_STOCK",
        mensaje: "Algunos productos ya no tienen stock suficiente",
        faltantes,
        url: null // el front se queda en la pantalla para corregir
      };
    }

    // 3. Saber si hay comida y/o bebida (una sola consulta)
    const tipos = await client.query(
      `SELECT DISTINCT cat.cacptipcat
       FROM aproduc pro JOIN acatpro cat ON pro.fapdcodcat = cat.pacpcodcat
       WHERE pro.papdcodpro = ANY($1)`,
      [productos.map((p) => p.codigo)]
    );
    const hayComida = tipos.rows.some((t) => t.cacptipcat === "COMIDA");
    const hayBebida = tipos.rows.some((t) => t.cacptipcat === "BEBIDA");

    // 4. Cabecera del pedido (el total se calcula en el paso 6)
    const codPedido = await siguienteCorrelativo(client, "apedpro");
    const ahora = new Date();
    await client.query(
      `INSERT INTO apedpro (pappcodped, cappcanper, capptipped, cappfecped, capphorped,
                            cappestcoc, cappestbar, capptotpag, fappcodusu, fappcodmes, cappactcoc, cappactbar,
                            fappcodcli, fappcodrep, cappdirent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,$12,$13,$14)`,
      [
        codPedido,
        esDeMesa ? datosMesa.nroPersonas : 0, // para llevar / delivery no hay comensales
        tipoPedido,
        ahora.toLocaleDateString("sv"),
        ahora.toLocaleTimeString("es-ES", { hour12: false }),
        hayComida ? "ESPERA" : null,
        hayBebida ? "ESPERA" : null,
        codUsuario,
        esDeMesa ? datosMesa.codMesa : mesaDelTipo(tipoPedido),
        hayComida ? true : null,
        hayBebida ? true : null,
        sinMesa?.cliente ?? null,
        sinMesa?.repartidor ?? null,
        sinMesa?.direccion ?? null
      ]
    );

    // 5. Detalles
    await insertarDetalles(client, codPedido, productos);

    // 6. Total calculado con los precios reales
    await recalcularTotal(client, codPedido);

    await client.query("COMMIT");
    return { success: true, codPedido, hayComida, hayBebida, stockActualizado };
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al guardar pedido:", error);
    return { success: false, tipo: "ERROR", mensaje: "Error interno al guardar el pedido" };
  } finally {
    client.release();
  }
}

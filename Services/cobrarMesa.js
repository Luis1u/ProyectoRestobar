import pool from "../config/db.js";
import { siguienteCorrelativo, recalcularTotal } from "./guardarPedido.js";
import { MESA_PARA_LLEVAR, MESA_DELIVERY } from "./formato.js";

// =================================================================
// COBRAR UNA MESA (Cajero) - HU12
//
// Mesa real: se cobran TODOS los pedidos activos y sin cobrar de la mesa, en un solo
//   cobro. Al terminar, la mesa queda LIBRE para un nuevo cliente.
// Para llevar / delivery: se cobra UN pedido a la vez (codPedido es obligatorio),
//   porque cada pedido es de un cliente distinto.
// En los dos casos solo se puede si todo lo pedido ya fue ENTREGADO.
// =================================================================

export const METODOS_PAGO = ["EFECTIVO", "QR", "TARJETA"];

// Cambio más alto que se acepta en efectivo (más que esto es casi seguro un error al escribir)
export const CAMBIO_MAXIMO = 1000;

// Redondea a 2 decimales (centavos)
function redondear(numero) {
  return Math.round(Number(numero) * 100) / 100;
}

// =================================================================
// DESCUENTO (opcional): lo decide el cajero al cobrar.
//   tipo  = "BS"         -> valor es un monto en Bs.   (ej. 10  = Bs. 10 menos)
//   tipo  = "PORCENTAJE" -> valor es un % del subtotal (ej. 10  = 10% menos)
// Devuelve { ok, monto, motivo } con el descuento en Bs. ya redondeado, o
// { ok: false, mensaje } si no tiene sentido (negativo, más que la cuenta...).
// El total a cobrar SIEMPRE es: subtotal - descuento.
// =================================================================
export function calcularDescuento(subtotal, descuento = {}) {
  const valor = Number(descuento?.valor) || 0;
  const tipo = descuento?.tipo === "PORCENTAJE" ? "PORCENTAJE" : "BS";
  const motivo = String(descuento?.motivo || "").trim().toUpperCase().slice(0, 100) || null;

  if (valor === 0) return { ok: true, monto: 0, motivo: null };
  if (!(valor > 0)) return { ok: false, mensaje: "El descuento no puede ser negativo" };
  if (tipo === "PORCENTAJE" && valor > 100) return { ok: false, mensaje: "El descuento no puede pasar del 100%" };

  const monto = redondear(tipo === "PORCENTAJE" ? (subtotal * valor) / 100 : valor);
  if (monto > subtotal) {
    return { ok: false, mensaje: `El descuento (Bs. ${monto.toFixed(2)}) es mayor que la cuenta (Bs. ${subtotal.toFixed(2)})` };
  }
  return { ok: true, monto, motivo };
}

// Calcula lo recibido y el cambio según el método.
// - EFECTIVO: el monto recibido debe alcanzar para el total.
// - QR / TARJETA: se recibe justo el total, sin cambio.
// (También lo usa la ruta de "corregir cobro")
export function calcularPago(metodo, total, montoRecibido) {
  if (!METODOS_PAGO.includes(metodo)) {
    return { ok: false, tipo: "METODO_INVALIDO", mensaje: "Método de pago inválido" };
  }
  if (metodo !== "EFECTIVO") {
    return { ok: true, recibido: total, cambio: 0 };
  }

  const recibido = redondear(montoRecibido);
  if (!(recibido >= total)) {
    return { ok: false, tipo: "MONTO_INSUFICIENTE", mensaje: `El monto recibido no alcanza (total Bs. ${total.toFixed(2)})` };
  }
  // Un cambio enorme casi siempre es un cero de más al escribir (ej. 1000 en vez de 100)
  if (recibido - total > CAMBIO_MAXIMO) {
    return {
      ok: false,
      tipo: "MONTO_MUY_ALTO",
      mensaje: `El monto recibido (Bs. ${recibido.toFixed(2)}) daría más de Bs. ${CAMBIO_MAXIMO} de cambio. Revisa si escribiste un cero de más.`
    };
  }
  return { ok: true, recibido, cambio: redondear(recibido - total) };
}

// true si una parte del pedido (cocina o bar) ya no tiene nada pendiente:
// no existe, está cancelada o ya se ENTREGÓ
function parteTerminada(activa, estado) {
  return activa !== true || estado === "ENTREGADO";
}

export async function cobrarMesaTransaccional({ codMesa, codPedido, metodo, montoRecibido, descuento, subtotalEsperado, codCajero }) {
  // Las "mesas especiales" (para llevar y delivery) siempre se cobran por pedido
  const esMesaEspecial = codMesa === MESA_PARA_LLEVAR || codMesa === MESA_DELIVERY;
  if (esMesaEspecial && !codPedido) {
    return { success: false, tipo: "NADA_POR_COBRAR", mensaje: "Elige el pedido que vas a cobrar" };
  }
  const pedidoUnico = esMesaEspecial ? codPedido : null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Bloquear los pedidos sin cobrar de la mesa (FOR UPDATE).
    //    Si dos cajeros cobran a la vez, el segundo espera y luego ya no
    //    encuentra nada (porque el primero los marcó como cobrados).
    const r = await client.query(
      `SELECT pappcodped, cappactcoc, cappestcoc, cappactbar, cappestbar
       FROM apedpro
       WHERE fappcodmes = $1 AND fappcodcaj IS NULL
         AND (cappactcoc = true OR cappactbar = true)
         AND ($2::text IS NULL OR pappcodped = $2)
       FOR UPDATE`,
      [codMesa, pedidoUnico]
    );
    if (r.rowCount === 0) {
      await client.query("ROLLBACK");
      return { success: false, tipo: "NADA_POR_COBRAR", mensaje: "Esta mesa ya fue cobrada o no tiene pedidos" };
    }
    const pedidos = r.rows;

    // 2. Todo tiene que estar ENTREGADO
    const faltaEntregar = pedidos.some(
      (p) => !parteTerminada(p.cappactcoc, p.cappestcoc) || !parteTerminada(p.cappactbar, p.cappestbar)
    );
    if (faltaEntregar) {
      await client.query("ROLLBACK");
      return { success: false, tipo: "FALTA_ENTREGAR", mensaje: "Todavía faltan productos por entregar en esta mesa" };
    }

    // 3. Subtotal = suma de los pedidos (recalculados con los precios actuales,
    //    así coincide con las líneas del ticket). Total = subtotal - descuento.
    const codigos = pedidos.map((p) => p.pappcodped);
    for (const codigo of codigos) {
      await recalcularTotal(client, codigo);
    }
    const suma = await client.query(
      `SELECT COALESCE(SUM(capptotpag), 0) AS total FROM apedpro WHERE pappcodped = ANY($1)`,
      [codigos]
    );
    const subtotal = redondear(suma.rows[0].total);

    // La cuenta que el cajero VIO debe ser la misma que se va a cobrar.
    // Si mientras tenía la ventana abierta cambió un precio o un pedido, no se cobra:
    // se le avisa para que revise (así nunca se cobra un monto distinto al que confirmó).
    if (subtotalEsperado !== undefined && subtotalEsperado !== null && subtotalEsperado !== "" &&
        Math.abs(redondear(subtotalEsperado) - subtotal) >= 0.01) {
      await client.query("ROLLBACK");
      return {
        success: false,
        tipo: "CUENTA_CAMBIO",
        mensaje: `La cuenta cambió mientras cobrabas: ahora es Bs. ${subtotal.toFixed(2)} (antes Bs. ${redondear(subtotalEsperado).toFixed(2)}). Revísala y vuelve a cobrar.`
      };
    }

    const desc = calcularDescuento(subtotal, descuento);
    if (!desc.ok) {
      await client.query("ROLLBACK");
      return { success: false, tipo: "DESCUENTO_INVALIDO", mensaje: desc.mensaje };
    }
    const total = redondear(subtotal - desc.monto);

    // 4. Recibido y cambio
    const pago = calcularPago(metodo, total, montoRecibido);
    if (!pago.ok) {
      await client.query("ROLLBACK");
      return { success: false, tipo: pago.tipo, mensaje: pago.mensaje };
    }

    // 5. Guardar el cobro
    const codPago = await siguienteCorrelativo(client, "apagped");
    const ahora = new Date();
    await client.query(
      `INSERT INTO apagped (papgcodpag, fapgcodmes, fapgcodcaj, capgmetpag, capgmontot,
                            capgmonrec, capgcambio, capgfecpag, capghorpag,
                            capgsubtot, capgdescue, capgmotdes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        codPago, codMesa, codCajero, metodo, total, pago.recibido, pago.cambio,
        ahora.toLocaleDateString("sv"),
        ahora.toLocaleTimeString("es-ES", { hour12: false }),
        subtotal, desc.monto, desc.motivo
      ]
    );

    // 6. Los pedidos quedan cobrados (quién cobró y con qué cobro)
    await client.query(
      `UPDATE apedpro SET fappcodcaj = $2, fappcodpag = $3 WHERE pappcodped = ANY($1)`,
      [codigos, codCajero, codPago]
    );

    // 7. La mesa queda LIBRE para un nuevo cliente (las mesas especiales nunca se ocupan)
    if (!esMesaEspecial) {
      await client.query(`UPDATE amesloc SET camlestmes = 'LIBRE' WHERE pamlcodmes = $1`, [codMesa]);
    }

    await client.query("COMMIT");
    return { success: true, codPago, subtotal, descuento: desc.monto, total, cambio: pago.cambio, mesaLiberada: !esMesaEspecial };
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al cobrar la mesa:", error);
    return { success: false, tipo: "ERROR", mensaje: "Error interno al cobrar la mesa" };
  } finally {
    client.release();
  }
}

// =================================================================
// PREPARAR LA BASE DE DATOS PARA EL DESCUENTO EN CAJA
//
// Cómo usarlo (desde la carpeta del proyecto):
//     node extras/crearDescuentoCaja.js
//
// Solo AGREGA columnas a la tabla de cobros (apagped). No borra datos.
// Si ya existen, no hace nada.
//   capgsubtot : suma de los pedidos ANTES del descuento
//   capgdescue : descuento en Bs. (0 si no hubo)
//   capgmotdes : motivo del descuento (opcional, ej. "CLIENTE FRECUENTE")
//
// capgmontot sigue siendo lo que de verdad se cobró:
//     capgmontot = capgsubtot - capgdescue
// Así todos los reportes de ventas (que suman capgmontot) siguen cuadrando.
// =================================================================
import pool from "../config/db.js";

const client = await pool.connect();
try {
  await client.query("BEGIN");

  await client.query(`ALTER TABLE apagped ADD COLUMN IF NOT EXISTS capgsubtot NUMERIC(10,2)`);
  await client.query(`ALTER TABLE apagped ADD COLUMN IF NOT EXISTS capgdescue NUMERIC(10,2) NOT NULL DEFAULT 0`);
  await client.query(`ALTER TABLE apagped ADD COLUMN IF NOT EXISTS capgmotdes VARCHAR(100)`);

  // Los cobros que ya existían no tuvieron descuento: subtotal = total
  await client.query(`UPDATE apagped SET capgsubtot = capgmontot WHERE capgsubtot IS NULL`);

  await client.query("COMMIT");
  console.log("Listo: columnas de descuento creadas en la tabla de cobros (apagped).");
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Error, no se cambió nada:", error.message);
} finally {
  client.release();
  await pool.end();
}

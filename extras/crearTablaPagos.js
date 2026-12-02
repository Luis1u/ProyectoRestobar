// =================================================================
// CREAR LA TABLA DE PAGOS (módulo de CAJA)
//
// Cómo usarlo (desde la carpeta del proyecto):
//     node extras/crearTablaPagos.js
//
// Solo AGREGA cosas (no borra ni cambia datos). Si ya existen, no hace nada.
//   1. Tabla apagped: un registro por cada cobro de una mesa
//   2. Columna apedpro.fappcodpag: con qué cobro se pagó cada pedido
// =================================================================
import pool from "../config/db.js";

const client = await pool.connect();
try {
  await client.query("BEGIN");

  // 1. Tabla de pagos (mismo estilo de nombres que las demás tablas)
  await client.query(`
    CREATE TABLE IF NOT EXISTS apagped (
      papgcodpag VARCHAR(50) PRIMARY KEY,                      -- código del cobro
      fapgcodmes VARCHAR(50) REFERENCES amesloc(pamlcodmes),   -- mesa cobrada
      fapgcodcaj VARCHAR(50) REFERENCES aususis(pauscodusu),   -- cajero que cobró
      capgmetpag VARCHAR(20) NOT NULL,                         -- EFECTIVO / QR / TARJETA
      capgmontot NUMERIC(10,2) NOT NULL,                       -- total cobrado
      capgmonrec NUMERIC(10,2) NOT NULL,                       -- monto recibido
      capgcambio NUMERIC(10,2) NOT NULL DEFAULT 0,             -- cambio devuelto
      capgfecpag DATE NOT NULL DEFAULT CURRENT_DATE,           -- fecha del cobro
      capghorpag TIME NOT NULL DEFAULT LOCALTIME(0)            -- hora del cobro
    )
  `);

  // 2. Cada pedido sabe con qué cobro se pagó
  await client.query(`
    ALTER TABLE apedpro
    ADD COLUMN IF NOT EXISTS fappcodpag VARCHAR(50) REFERENCES apagped(papgcodpag)
  `);

  await client.query("COMMIT");
  console.log("Listo: tabla apagped y columna apedpro.fappcodpag creadas.");
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Error, no se creó nada:", error.message);
} finally {
  client.release();
  await pool.end();
}

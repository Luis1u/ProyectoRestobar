// =================================================================
// PREPARAR LA BASE DE DATOS PARA "PARA LLEVAR" Y "DELIVERY"
//
// Cómo usarlo (desde la carpeta del proyecto):
//     node extras/crearModuloDelivery.js
//
// Solo AGREGA o AMPLÍA cosas (no borra datos). Si ya existen, no hace nada.
//   1. apedpro.cappdirent : dirección de entrega de un pedido delivery
//   2. amesloc.camlnummes : de 2 a 20 caracteres (para poder escribir "PARA LLEVAR")
//   3. Dos "mesas especiales" (no son mesas reales, no se ven en las listas de mesas):
//        amesloc-PARALLEVAR  y  amesloc-DELIVERY
//      Sirven para que un pedido sin mesa pueda usar los mismos listados y cobros
//      que los pedidos de mesa.
//
// Un pedido usa estas columnas que ya existían:
//   capptipped  -> 'LOCAL' (mesa) | 'LLEVAR' | 'DELIVERY'
//   fappcodcli  -> cliente (tabla aclient)
//   fappcodrep  -> repartidor (tabla arepart)  [solo delivery]
// =================================================================
import pool from "../config/db.js";

const client = await pool.connect();
try {
  await client.query("BEGIN");

  await client.query(`ALTER TABLE apedpro ADD COLUMN IF NOT EXISTS cappdirent VARCHAR(250)`);
  await client.query(`ALTER TABLE amesloc ALTER COLUMN camlnummes TYPE VARCHAR(20)`);

  const especiales = [
    ["amesloc-PARALLEVAR", "PARA LLEVAR", "Pedidos para llevar (no es una mesa)"],
    ["amesloc-DELIVERY", "DELIVERY", "Pedidos delivery (no es una mesa)"]
  ];
  for (const [codigo, nombre, descripcion] of especiales) {
    await client.query(
      `INSERT INTO amesloc (pamlcodmes, camlnummes, camlestmes, camlactmes, camlcapmes, camldesmes)
       VALUES ($1, $2, 'LIBRE', false, '0', $3)
       ON CONFLICT (pamlcodmes) DO NOTHING`,
      [codigo, nombre, descripcion]
    );
  }

  await client.query("COMMIT");
  console.log("Listo: columna de dirección y mesas especiales (PARA LLEVAR / DELIVERY) creadas.");
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Error, no se cambió nada:", error.message);
} finally {
  client.release();
  await pool.end();
}

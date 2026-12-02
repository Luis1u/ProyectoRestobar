// =================================================================
// REINICIAR PEDIDOS Y MESAS (empezar de cero)
//
// Cómo usarlo (desde la carpeta del proyecto):
//     node extras/reiniciarPedidos.js
//
// 1. Guarda un respaldo en extras/respaldos/ (pedidos, detalle y mesas)
// 2. Borra TODOS los pedidos (apedpro), su detalle (adetped) y los cobros (apagped)
// 3. Borra las mesas y crea 20 mesas nuevas, todas LIBRES (más las 2 "mesas especiales")
// 4. Reinicia los correlativos de pedidos, detalle, cobros y mesas
//
// NO toca usuarios, personas, categorías ni productos.
// (Necesita la tabla de cobros: node extras/crearTablaPagos.js
//  y las mesas especiales: node extras/crearModuloDelivery.js)
// NO borra los clientes ni los repartidores.
// =================================================================
import fs from "fs";
import pool from "../config/db.js";

const CANTIDAD_MESAS = 20;

// Capacidad y ubicación de cada mesa (mesas 1-10 salón, 11-20 terraza)
function datosMesa(numero) {
  const capacidades = [2, 4, 4, 6]; // se repite: 2, 4, 4, 6, 2, 4, 4, 6...
  return {
    capacidad: capacidades[(numero - 1) % capacidades.length],
    descripcion: numero <= 10 ? "SALON PRINCIPAL" : "TERRAZA"
  };
}

// 1. Respaldo en JSON (por si se necesita revisar algo después)
async function guardarRespaldo() {
  const respaldo = {
    fecha: new Date().toISOString(),
    apedpro: (await pool.query("SELECT * FROM apedpro")).rows,
    adetped: (await pool.query("SELECT * FROM adetped")).rows,
    amesloc: (await pool.query("SELECT * FROM amesloc")).rows,
    apagped: (await pool.query("SELECT * FROM apagped")).rows
  };
  fs.mkdirSync("extras/respaldos", { recursive: true });
  const archivo = `extras/respaldos/respaldo-${respaldo.fecha.slice(0, 19).replace(/:/g, "-")}.json`;
  fs.writeFileSync(archivo, JSON.stringify(respaldo, null, 2));
  console.log(`Respaldo guardado en ${archivo} (${respaldo.apedpro.length} pedidos, ${respaldo.amesloc.length} mesas)`);
}

await guardarRespaldo();

// 2, 3 y 4 en UNA transacción: si algo falla no se borra nada
const client = await pool.connect();
try {
  await client.query("BEGIN");

  // En este orden, porque cada tabla apunta a la siguiente
  await client.query("DELETE FROM adetped");
  await client.query("DELETE FROM apedpro");
  await client.query("DELETE FROM apagped");
  await client.query("DELETE FROM amesloc");

  // Los correlativos vuelven a 0 (el próximo pedido será el 1)
  await client.query(
    `UPDATE xnumcor SET cxncnumcor = 0 WHERE pxnctipcor IN ('apedpro', 'adetped', 'apagped', 'amesloc')`
  );

  for (let numero = 1; numero <= CANTIDAD_MESAS; numero++) {
    const { capacidad, descripcion } = datosMesa(numero);
    const codigo = `amesloc-${String(numero).padStart(11, "0")}`;
    await client.query(
      `INSERT INTO amesloc (pamlcodmes, camlnummes, camlestmes, camlactmes, camlcapmes, camldesmes)
       VALUES ($1, $2, 'LIBRE', true, $3, $4)`,
      [codigo, String(numero), String(capacidad), descripcion]
    );
  }
  await client.query(`UPDATE xnumcor SET cxncnumcor = $1 WHERE pxnctipcor = 'amesloc'`, [CANTIDAD_MESAS]);

  // Las "mesas especiales" de los pedidos para llevar y delivery (ver extras/crearModuloDelivery.js)
  for (const [codigo, nombre] of [["amesloc-PARALLEVAR", "PARA LLEVAR"], ["amesloc-DELIVERY", "DELIVERY"]]) {
    await client.query(
      `INSERT INTO amesloc (pamlcodmes, camlnummes, camlestmes, camlactmes, camlcapmes, camldesmes)
       VALUES ($1, $2, 'LIBRE', false, '0', 'No es una mesa')`,
      [codigo, nombre]
    );
  }

  await client.query("COMMIT");
  console.log(`Listo: pedidos borrados y ${CANTIDAD_MESAS} mesas LIBRES creadas.`);
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Error, no se borró nada:", error.message);
} finally {
  client.release();
  await pool.end();
}

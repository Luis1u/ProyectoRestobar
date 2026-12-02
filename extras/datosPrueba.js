// =================================================================
// DATOS DE PRUEBA: categorías y productos para el menú
//
// Cómo usarlo (desde la carpeta del proyecto):
//     node extras/datosPrueba.js
//
// - Usa los mismos códigos correlativos que la app (tabla xnumcor).
// - Si una categoría o producto ya existe (mismo nombre), lo salta:
//   se puede correr varias veces sin duplicar nada.
// =================================================================
import pool from "../config/db.js";
import { siguienteCorrelativo } from "../Services/guardarPedido.js";

// Menú a insertar: categoría -> productos [nombre, ingredientes, precio, stock]
const menu = [
  {
    nombre: "PIZZAS", tipo: "COMIDA", descripcion: "TODA CLASE DE PIZZAS",
    productos: [
      ["PIZZA HAWAIANA", "JAMON, PIÑA, QUESO", 55, 20],
      ["PIZZA PEPPERONI", "PEPPERONI, QUESO, SALSA DE TOMATE", 52, 20],
      ["PIZZA VEGETARIANA", "PIMENTON, CHAMPIÑON, CEBOLLA, ACEITUNA", 48, 15]
    ]
  },
  {
    nombre: "HAMBURGUESAS", tipo: "COMIDA", descripcion: "HAMBURGUESAS CON PAPAS",
    productos: [
      ["HAMBURGUESA CLASICA", "CARNE, LECHUGA, TOMATE, QUESO", 30, 25],
      ["HAMBURGUESA DOBLE", "DOBLE CARNE, DOBLE QUESO, TOCINO", 42, 20],
      ["HAMBURGUESA DE POLLO", "POLLO APANADO, LECHUGA, MAYONESA", 32, 20]
    ]
  },
  {
    nombre: "POLLOS", tipo: "COMIDA", descripcion: "POLLO FRITO Y A LA BRASA",
    productos: [
      ["1/4 POLLO A LA BRASA", "CON PAPAS Y ENSALADA", 35, 30],
      ["ALITAS BBQ (8 UNID.)", "SALSA BBQ, PAPAS", 40, 20],
      ["SALCHIPAPA", "SALCHICHA, PAPAS FRITAS, SALSAS", 22, 30]
    ]
  },
  {
    nombre: "POSTRES", tipo: "COMIDA", descripcion: "POSTRES Y DULCES",
    productos: [
      ["TORTA DE CHOCOLATE", "PORCION", 18, 12],
      ["HELADO 2 BOLAS", "VAINILLA, CHOCOLATE O FRUTILLA", 15, 20]
    ]
  },
  {
    nombre: "GASEOSAS", tipo: "BEBIDA", descripcion: "TODO TIPO DE GASESOSA",
    productos: [
      ["SPRITE 2 LTS", "", 18, 30],
      ["FANTA 2 LTS", "", 18, 30],
      ["COCA COLA PERSONAL", "500 ML", 8, 40]
    ]
  },
  {
    nombre: "JUGOS", tipo: "BEBIDA", descripcion: "JUGOS NATURALES",
    productos: [
      ["JUGO DE NARANJA", "VASO", 12, 25],
      ["LIMONADA", "JARRA 1 LT", 20, 20],
      ["JUGO DE FRUTILLA CON LECHE", "VASO", 15, 20]
    ]
  },
  {
    nombre: "CERVEZAS", tipo: "BEBIDA", descripcion: "CERVEZAS NACIONALES",
    productos: [
      ["PACEÑA 620 ML", "", 20, 48],
      ["HUARI 620 ML", "", 22, 36],
      ["CERVEZA ARTESANAL", "330 ML", 28, 24]
    ]
  },
  {
    nombre: "CAFES", tipo: "BEBIDA", descripcion: "CAFES E INFUSIONES",
    productos: [
      ["CAFE AMERICANO", "", 10, 50],
      ["CAPUCHINO", "", 15, 40],
      ["TE / MATE", "MANZANILLA, COCA O ANIS", 7, 50]
    ]
  }
];

// Devuelve el código de la categoría (la crea si no existe)
async function obtenerOCrearCategoria(client, cat) {
  const existe = await client.query(`SELECT pacpcodcat FROM acatpro WHERE cacpnomcat = $1`, [cat.nombre]);
  if (existe.rowCount > 0) return existe.rows[0].pacpcodcat;

  const codigo = await siguienteCorrelativo(client, "acatpro");
  await client.query(
    `INSERT INTO acatpro (pacpcodcat, cacpnomcat, cacpdescat, cacpestcat, cacptipcat)
     VALUES ($1, $2, $3, true, $4)`,
    [codigo, cat.nombre, cat.descripcion, cat.tipo]
  );
  console.log(`+ categoría ${cat.nombre}`);
  return codigo;
}

// Crea el producto si no existe uno con el mismo nombre
async function crearProducto(client, codCategoria, [nombre, ingredientes, precio, stock]) {
  const existe = await client.query(`SELECT 1 FROM aproduc WHERE capdnompro = $1`, [nombre]);
  if (existe.rowCount > 0) return;

  const codigo = await siguienteCorrelativo(client, "aproduc");
  await client.query(
    `INSERT INTO aproduc (papdcodpro, capdnompro, capddespro, capdingpro, capdstopro,
                          capdpreven, capdestpro, fapdcodcat, capdfeccre, capdfecmod)
     VALUES ($1, $2, $2, $3, $4, $5, true, $6, NOW(), NOW())`,
    [codigo, nombre, ingredientes, stock, precio, codCategoria]
  );
  console.log(`  + ${nombre}`);
}

// Todo en una transacción: si algo falla, no queda nada a medias
const client = await pool.connect();
try {
  await client.query("BEGIN");
  for (const cat of menu) {
    const codCategoria = await obtenerOCrearCategoria(client, cat);
    for (const producto of cat.productos) {
      await crearProducto(client, codCategoria, producto);
    }
  }
  await client.query("COMMIT");
  console.log("Listo: datos de prueba insertados.");
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Error, no se insertó nada:", error.message);
} finally {
  client.release();
  await pool.end();
}

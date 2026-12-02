import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import pool from "./config/db.js";
import session from "express-session";
import { etiquetaMesa } from "./Services/formato.js";

import RutaPersona from "./Routes/Persona.js";
import RutaCategoria from "./Routes/Categoria.js";
import RutaMesa from "./Routes/Mesa.js";
import RutaProducto from "./Routes/Producto.js";
import RutaUsuario from "./Routes/Usuario.js";
import RutaLogin from "./Routes/Login.js";
import RutaMesero from "./Routes/Mesero.js"
import RutaAdministrador from "./Routes/Administrador.js"

import RutaCocinero from "./Routes/Cocinero.js"
import RutaBartender from "./Routes/Bartender.js"
import RutaCajero from "./Routes/Cajero.js"
import RutaReporte from "./Routes/Reporte.js"
import RutaCliente from "./Routes/Cliente.js"
import RutaRepartidor from "./Routes/Repartidor.js"

import cierreSession from "./middlewares/auth.js"




import { estaAutenticado, verificarRol } from "./middlewares/auth.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const io = new Server(server, {
  pingTimeout: 60000,
  pingInterval: 25000
});
app.set("io", io);

// Configuración de plantillas y estáticos
app.set("view engine", "ejs");
app.locals.etiquetaMesa = etiquetaMesa; // las vistas la usan: <%= etiquetaMesa(pedido.mesa) %>
app.use(express.static("public"));


app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(
  session({
    secret: "secreto_clave_segura",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false, // En 'false' para que funcione en localhost (sin HTTPS)
      maxAge: 1000 * 60 * 60 * 4 // Duración de la cookie (ej: 4 horas)
    }
  })
);
app.get('/',(req, res)=>{
 res.sendFile(path.join(process.cwd(), "public", "Login.html"));
})



// 1. Ruta pública para Login
app.use("/login", RutaLogin);
app.use('/session',cierreSession);

// 2. Rutas del ADMINISTRADOR
app.use("/persona", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaPersona);
app.use("/categoria", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaCategoria);
app.use("/mesa", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaMesa);
app.use("/producto", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaProducto);
app.use("/usuario", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaUsuario);
app.use("/administrador", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaAdministrador);
app.use("/reporte", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaReporte);
app.use("/cliente", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaCliente);
app.use("/repartidor", estaAutenticado, verificarRol('ADMINISTRADOR'), RutaRepartidor);

// 3. Rutas según cada ROL
app.use("/mesero", estaAutenticado, verificarRol('MESERO'), RutaMesero);
app.use("/cocinero", estaAutenticado, verificarRol('COCINERO'), RutaCocinero);
app.use("/bartender", estaAutenticado, verificarRol('BARTENDER'), RutaBartender);
app.use("/cajero", estaAutenticado, verificarRol('CAJERO'), RutaCajero);




app.use((req, res) => {
  const esFetch = req.headers['accept']?.includes('json') || 
                  req.headers['x-requested-with'] === 'XMLHttpRequest' ||
                  req.headers['sec-fetch-dest'] === 'empty';

  if (esFetch) {

    return res.status(200).send('<img src="x" onerror="window.location.href=\'/login\';" style="display:none;">');
  }


  return res.redirect('/login');
});


io.on("connection", (socket) => {
    console.log(`⚡ Cliente conectado: ${socket.id}`);
    
    socket.on("disconnect", (reason) => {
        console.log(`❌ Cliente desconectado: ${socket.id} | Motivo: ${reason}`);
    });
});

const PUERTO = 3000;


server.listen(PUERTO, "0.0.0.0", () => {
  const ipLocal = '192.168.1.17';
  console.log(`\n Servidor activo:`);
  console.log(`   -     http://localhost:${PUERTO}`);
  console.log(`   -  http://${ipLocal}:${PUERTO}\n`);
});

const cerrarConexiones = async () => {
  console.log("Cerrando pool de conexiones PostgreSQL...");
  await pool.end();
  process.exit(0);
};

process.on("SIGINT", cerrarConexiones);
process.on("SIGTERM", cerrarConexiones);


// Definición de Rutas
/* app.use("/login", RutaLogin);
app.use("/persona", RutaPersona);
app.use("/categoria", RutaCategoria);
app.use("/mesa", RutaMesa);
app.use("/producto", RutaProducto);
app.use("/usuario", RutaUsuario);
app.use("/usuario", RutaUsuario);
app.use("/mesero", RutaMesero);
app.use("/pedido", RutaPedido);
app.use("/cocinero",RutaCocinero);
app.use("/bartender",RutaBartender); */
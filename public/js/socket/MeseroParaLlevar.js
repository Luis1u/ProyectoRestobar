import { io } from "/socket.io/socket.io.esm.min.js";
const socket = io();

// Tiempo real: si el administrador agrega, cambia o elimina un cliente,
// la lista se recarga sola (se conserva lo que el mesero estaba buscando).
socket.on("clienteCambiado", () => window.location.reload());

import { io } from "/socket.io/socket.io.esm.min.js";
const socket = io();

// Tiempo real: si una mesa se ocupa (pedido nuevo) o se libera (pedido cancelado),
// se recarga la página para que la lista de "mis mesas" esté siempre al día.
socket.on("estadoMesaCambiado", () => window.location.reload());

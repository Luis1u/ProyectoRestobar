import { Router } from "express";

import Aclient from "../Models/aclient.js";
import { siguienteCorrelativo } from "../Services/guardarPedido.js";
import pool from "../config/db.js";

const router = Router();

// =================================================================
// CLIENTES (administrador). El mesero los elige para un pedido "para llevar"
// y el administrador para un pedido "delivery".
// =================================================================

// Lee y limpia lo que llega del formulario
function leerCliente(body) {
  return {
    cacerazsoc: String(body.cacerazsoc || "").trim().toUpperCase(),
    cacenitcli: String(body.cacenitcli || "").trim().toUpperCase(),
    cacetelcli: String(body.cacetelcli || "").replace(/\D/g, ""), // solo números
    cacedircli: String(body.cacedircli || "").trim().toUpperCase()
  };
}

// Revisa los datos. Devuelve null si está bien, o "ERROR:campo|mensaje" para mostrarlo bajo ese campo
function validarCliente(datos) {
  if (datos.cacerazsoc.length < 3) return "ERROR:cacerazsoc|Escribe el nombre del cliente (mínimo 3 letras)";
  if (datos.cacetelcli.length < 7 || datos.cacetelcli.length > 12) return "ERROR:cacetelcli|El celular debe tener entre 7 y 12 números";
  return null;
}

// Avisa en tiempo real: el mesero que está eligiendo cliente ve la lista actualizada
function avisarCambio(req) {
  req.app.get("io").emit("clienteCambiado");
}

router.get("/lista", async (req, res) => {
  res.render("ClienteLista", { clientes: await new Aclient().lista() });
});

router.get("/nuevo", (req, res) => {
  res.render("FRMCliente", { cliente: null });
});

router.post("/guardar", async (req, res) => {
  const datos = leerCliente(req.body);
  const error = validarCliente(datos);
  if (error) return res.send(error);

  const cliente = Object.assign(new Aclient(), datos);
  if (await cliente.existeNit(datos.cacenitcli)) return res.send("ERROR:cacenitcli|Ya hay un cliente con este NIT / carnet");

  cliente.pacecodcli = await siguienteCorrelativo(pool, "aclient");
  const guardado = await cliente.grabar();
  if (guardado) avisarCambio(req);

  res.render("Mensaje", {
    tipo: guardado ? "exito" : "fallo",
    texto: guardado ? "Cliente guardado correctamente" : "No se pudo guardar el cliente",
    url: "/cliente/lista"
  });
});

router.get("/prepMod/:id", async (req, res) => {
  const cliente = new Aclient();
  cliente.pacecodcli = req.params.id;
  await cliente.obtenerDatos();
  res.render("FRMCliente", { cliente });
});

router.post("/modificar/:id", async (req, res) => {
  const datos = leerCliente(req.body);
  const error = validarCliente(datos);
  if (error) return res.send(error);

  const cliente = Object.assign(new Aclient(), datos, { pacecodcli: req.params.id });
  if (await cliente.existeNit(datos.cacenitcli)) return res.send("ERROR:cacenitcli|Ya hay un cliente con este NIT / carnet");

  const guardado = await cliente.modificar();
  if (guardado) avisarCambio(req);

  res.render("Mensaje", {
    tipo: guardado ? "exito" : "fallo",
    texto: guardado ? "Cliente modificado correctamente" : "No se pudo modificar el cliente",
    url: "/cliente/lista"
  });
});

// "Eliminar" y "Dar alta" solo cambian el estado del cliente
router.get("/eliminar/:id", async (req, res) => cambiarEstado(req, res, false));
router.get("/darAlta/:id", async (req, res) => cambiarEstado(req, res, true));

async function cambiarEstado(req, res, activo) {
  const cliente = new Aclient();
  cliente.pacecodcli = req.params.id;
  const hecho = await cliente.cambiarEstado(activo);
  if (hecho) avisarCambio(req);

  res.render("Mensaje", {
    tipo: hecho ? "exito" : "fallo",
    texto: hecho ? (activo ? "Cliente dado de alta" : "Cliente eliminado") : "No se pudo cambiar el estado del cliente",
    url: "/cliente/lista"
  });
}

export default router;

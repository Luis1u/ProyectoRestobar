import { Router } from "express";

import Arepart from "../Models/arepart.js";
import { siguienteCorrelativo } from "../Services/guardarPedido.js";
import pool from "../config/db.js";

const router = Router();

// =================================================================
// REPARTIDORES (administrador). Un repartidor es una persona ya registrada
// en "Lista de Personas" más su vehículo. Su celular recibe el pedido por WhatsApp.
// =================================================================

const VEHICULOS = ["MOTO", "BICICLETA", "AUTO", "A PIE"];

router.get("/lista", async (req, res) => {
  res.render("RepartidorLista", { repartidores: await new Arepart().lista() });
});

router.get("/nuevo", async (req, res) => {
  const personas = await new Arepart().personasDisponibles();
  res.render("FRMRepartidor", { repartidor: null, personas, VEHICULOS });
});

router.post("/guardar", async (req, res) => {
  const { farpcodper, carptipveh } = req.body;
  const repartidor = new Arepart();

  // La persona elegida debe existir, estar disponible y tener celular (para el WhatsApp)
  const personas = await repartidor.personasDisponibles();
  const persona = personas.find((p) => p.papscodper === farpcodper);
  if (!persona) return res.send("ERROR:farpcodper|Elige una persona de la lista");
  if (!persona.capsnumcel) return res.send("ERROR:farpcodper|Esta persona no tiene celular registrado: agrégalo en Lista de Personas");
  if (!VEHICULOS.includes(carptipveh)) return res.send("ERROR:carptipveh|Elige el vehículo");

  repartidor.parpcodrep = await siguienteCorrelativo(pool, "arepart");
  repartidor.farpcodper = farpcodper;
  repartidor.carptipveh = carptipveh;
  const guardado = await repartidor.grabar();

  res.render("Mensaje", {
    tipo: guardado ? "exito" : "fallo",
    texto: guardado ? "Repartidor guardado correctamente" : "No se pudo guardar el repartidor",
    url: "/repartidor/lista"
  });
});

router.get("/prepMod/:id", async (req, res) => {
  const repartidor = new Arepart();
  repartidor.parpcodrep = req.params.id;
  await repartidor.obtenerDatos();
  res.render("FRMRepartidor", { repartidor, personas: [], VEHICULOS });
});

// Al modificar solo se cambia el vehículo (la persona no cambia)
router.post("/modificar/:id", async (req, res) => {
  if (!VEHICULOS.includes(req.body.carptipveh)) return res.send("ERROR:carptipveh|Elige el vehículo");

  const repartidor = new Arepart();
  repartidor.parpcodrep = req.params.id;
  repartidor.carptipveh = req.body.carptipveh;
  const guardado = await repartidor.modificar();

  res.render("Mensaje", {
    tipo: guardado ? "exito" : "fallo",
    texto: guardado ? "Repartidor modificado correctamente" : "No se pudo modificar el repartidor",
    url: "/repartidor/lista"
  });
});

router.get("/eliminar/:id", async (req, res) => cambiarEstado(req, res, false));
router.get("/darAlta/:id", async (req, res) => cambiarEstado(req, res, true));

async function cambiarEstado(req, res, activo) {
  const repartidor = new Arepart();
  repartidor.parpcodrep = req.params.id;
  const hecho = await repartidor.cambiarEstado(activo);

  res.render("Mensaje", {
    tipo: hecho ? "exito" : "fallo",
    texto: hecho ? (activo ? "Repartidor dado de alta" : "Repartidor eliminado") : "No se pudo cambiar el estado del repartidor",
    url: "/repartidor/lista"
  });
}

export default router;

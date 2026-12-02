import pool from "../config/db.js";

// =================================================================
// REPARTIDORES (tabla arepart)
// Un repartidor es una PERSONA (aperson) que además tiene un vehículo.
// Su celular (aperson.capsnumcel) es al que se manda el pedido por WhatsApp.
// =================================================================
class arepart {
  constructor() {
    this.parpcodrep = "";   // código: arepart-00000000001
    this.farpcodper = "";   // persona (aperson)
    this.carptipveh = "";   // vehículo: MOTO, BICICLETA, AUTO...
    this.carpestrep = true; // true = activo
    this.carpestope = "DISPONIBLE";
  }

  // Repartidores con los datos de su persona (para la lista del administrador)
  async lista() {
    try {
      const resultado = await pool.query(
        `SELECT rep.parpcodrep, rep.carptipveh, rep.carpestrep, rep.farpcodper,
                per.capsnomper || ' ' || per.capsapepat AS nombre, per.capsnumcid, per.capsnumcel
         FROM arepart rep JOIN aperson per ON rep.farpcodper = per.papscodper
         ORDER BY per.capsapepat, per.capsnomper`
      );
      return resultado.rows;
    } catch (error) {
      console.error("Error al listar repartidores:", error);
      return [];
    }
  }

  // Solo los activos (para elegir en un pedido delivery)
  async listaActiva() {
    const todos = await this.lista();
    return todos.filter((r) => r.carpestrep === true);
  }

  // Carga los datos del repartidor cuyo código está en this.parpcodrep
  async obtenerDatos() {
    try {
      const resultado = await pool.query(
        `SELECT rep.parpcodrep, rep.carptipveh, rep.carpestrep, rep.carpestope, rep.farpcodper,
                per.capsnomper || ' ' || per.capsapepat AS nombre, per.capsnumcid, per.capsnumcel
         FROM arepart rep JOIN aperson per ON rep.farpcodper = per.papscodper
         WHERE rep.parpcodrep = $1`,
        [this.parpcodrep]
      );
      if (resultado.rowCount === 0) return false;
      Object.assign(this, resultado.rows[0]);
      return true;
    } catch (error) {
      console.error("Error al obtener el repartidor:", error);
      return false;
    }
  }

  // Personas activas que todavía NO son repartidores (para el formulario "Nuevo")
  async personasDisponibles() {
    try {
      const resultado = await pool.query(
        `SELECT papscodper, capsnumcid, capsnomper, capsapepat, capsnumcel
         FROM aperson
         WHERE capsestper = true
           AND papscodper NOT IN (SELECT farpcodper FROM arepart WHERE farpcodper IS NOT NULL)
         ORDER BY capsapepat, capsnomper`
      );
      return resultado.rows;
    } catch (error) {
      console.error("Error al listar personas para repartidor:", error);
      return [];
    }
  }

  async grabar() {
    try {
      await pool.query(
        `INSERT INTO arepart (parpcodrep, farpcodper, carptipveh, carpestrep, carpestope)
         VALUES ($1, $2, $3, $4, $5)`,
        [this.parpcodrep, this.farpcodper, this.carptipveh, this.carpestrep, this.carpestope]
      );
      return true;
    } catch (error) {
      console.error("Error al grabar el repartidor:", error);
      return false;
    }
  }

  async modificar() {
    try {
      await pool.query(`UPDATE arepart SET carptipveh = $2 WHERE parpcodrep = $1`, [this.parpcodrep, this.carptipveh]);
      return true;
    } catch (error) {
      console.error("Error al modificar el repartidor:", error);
      return false;
    }
  }

  // "Eliminar" = desactivar (sus entregas viejas siguen existiendo)
  async eliminar() {
    return await this.cambiarEstado(false);
  }

  async darAlta() {
    return await this.cambiarEstado(true);
  }

  async cambiarEstado(activo) {
    try {
      await pool.query(`UPDATE arepart SET carpestrep = $2 WHERE parpcodrep = $1`, [this.parpcodrep, activo]);
      return true;
    } catch (error) {
      console.error("Error al cambiar el estado del repartidor:", error);
      return false;
    }
  }
}

export default arepart;

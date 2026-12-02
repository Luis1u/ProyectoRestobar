import pool from "../config/db.js";

// =================================================================
// CLIENTES (tabla aclient)
// Los registra el administrador. El mesero los elige para un pedido
// "para llevar" y el administrador para un pedido "delivery".
// =================================================================
class aclient {
  constructor() {
    this.pacecodcli = "";   // código: aclient-00000000001
    this.cacerazsoc = "";   // nombre o razón social
    this.cacenitcli = "";   // NIT o carnet
    this.cacetelcli = "";   // celular
    this.cacedircli = "";   // dirección de entrega habitual
    this.caceestcli = true; // true = activo
  }

  // Todos los clientes (para la lista del administrador)
  async lista() {
    try {
      const resultado = await pool.query(
        `SELECT pacecodcli, cacerazsoc, cacenitcli, cacetelcli, cacedircli, caceestcli
         FROM aclient ORDER BY cacerazsoc`
      );
      return resultado.rows;
    } catch (error) {
      console.error("Error al listar clientes:", error);
      return [];
    }
  }

  // Solo los activos (para elegir en un pedido)
  async listaActiva() {
    try {
      const resultado = await pool.query(
        `SELECT pacecodcli, cacerazsoc, cacenitcli, cacetelcli, cacedircli
         FROM aclient WHERE caceestcli = true ORDER BY cacerazsoc`
      );
      return resultado.rows;
    } catch (error) {
      console.error("Error al listar clientes activos:", error);
      return [];
    }
  }

  // Carga los datos del cliente cuyo código está en this.pacecodcli
  async obtenerDatos() {
    try {
      const resultado = await pool.query(
        `SELECT pacecodcli, cacerazsoc, cacenitcli, cacetelcli, cacedircli, caceestcli
         FROM aclient WHERE pacecodcli = $1`,
        [this.pacecodcli]
      );
      if (resultado.rowCount === 0) return false;
      Object.assign(this, resultado.rows[0]);
      return true;
    } catch (error) {
      console.error("Error al obtener el cliente:", error);
      return false;
    }
  }

  // true si ya hay OTRO cliente con ese NIT / carnet (si viene vacío, no se compara)
  async existeNit(nit) {
    if (!nit) return false;
    try {
      const resultado = await pool.query(
        `SELECT 1 FROM aclient WHERE cacenitcli = $1 AND pacecodcli <> $2 LIMIT 1`,
        [nit, this.pacecodcli || ""]
      );
      return resultado.rowCount > 0;
    } catch (error) {
      console.error("Error al verificar el NIT del cliente:", error);
      return false;
    }
  }

  async grabar() {
    try {
      await pool.query(
        `INSERT INTO aclient (pacecodcli, cacerazsoc, cacenitcli, cacetelcli, cacedircli, caceestcli)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [this.pacecodcli, this.cacerazsoc, this.cacenitcli, this.cacetelcli, this.cacedircli, this.caceestcli]
      );
      return true;
    } catch (error) {
      console.error("Error al grabar el cliente:", error);
      return false;
    }
  }

  async modificar() {
    try {
      await pool.query(
        `UPDATE aclient SET cacerazsoc = $2, cacenitcli = $3, cacetelcli = $4, cacedircli = $5
         WHERE pacecodcli = $1`,
        [this.pacecodcli, this.cacerazsoc, this.cacenitcli, this.cacetelcli, this.cacedircli]
      );
      return true;
    } catch (error) {
      console.error("Error al modificar el cliente:", error);
      return false;
    }
  }

  // "Eliminar" = desactivar (los pedidos viejos del cliente siguen existiendo)
  async eliminar() {
    return await this.cambiarEstado(false);
  }

  async darAlta() {
    return await this.cambiarEstado(true);
  }

  async cambiarEstado(activo) {
    try {
      await pool.query(`UPDATE aclient SET caceestcli = $2 WHERE pacecodcli = $1`, [this.pacecodcli, activo]);
      return true;
    } catch (error) {
      console.error("Error al cambiar el estado del cliente:", error);
      return false;
    }
  }
}

export default aclient;

// =================================================================
// PIEZAS DE SQL QUE SE REPITEN EN LAS CONSULTAS DE PEDIDOS
// Se usan con estos nombres (alias) de tablas:
//   ped = apedpro   mes = amesloc   cli = aclient   rep = arepart   perRep = aperson (del repartidor)
// =================================================================

// Une el cliente y el repartidor de un pedido (si no tiene, quedan vacíos)
export const UNIR_CLIENTE_Y_REPARTIDOR = `
  LEFT JOIN aclient cli ON ped.fappcodcli = cli.pacecodcli
  LEFT JOIN arepart rep ON ped.fappcodrep = rep.parpcodrep
  LEFT JOIN aperson perRep ON rep.farpcodper = perRep.papscodper`;

// Título del pedido para las tarjetas (se guarda con el nombre camlnummes para que
// las pantallas que ya existen sigan funcionando sin cambios):
//   pedido de mesa  -> "5"
//   para llevar     -> "PARA LLEVAR - JUAN PEREZ"
//   delivery        -> "DELIVERY - JUAN PEREZ"
export const TITULO_PEDIDO = `
  CASE ped.capptipped
    WHEN 'LLEVAR'   THEN 'PARA LLEVAR - ' || COALESCE(cli.cacerazsoc, '')
    WHEN 'DELIVERY' THEN 'DELIVERY - ' || COALESCE(cli.cacerazsoc, '')
    ELSE mes.camlnummes
  END`;

// Nombre del repartidor ("JUAN PEREZ"), vacío si el pedido no es delivery
export const NOMBRE_REPARTIDOR = `perRep.capsnomper || ' ' || perRep.capsapepat`;

// Solo las mesas REALES (las "especiales" tienen un código sin número)
export const SOLO_MESAS_REALES = `pamlcodmes ~ '^amesloc-[0-9]+$'`;

// Título de un COBRO (alias pag = apagped, mes = amesloc):
//   mesa real    -> "5"
//   para llevar  -> "PARA LLEVAR - JUAN PEREZ"  (el cliente del pedido cobrado)
//   delivery     -> "DELIVERY - JUAN PEREZ"
export const TITULO_COBRO = `
  CASE WHEN mes.pamlcodmes ~ '^amesloc-[0-9]+$' THEN mes.camlnummes
  ELSE mes.camlnummes || COALESCE(' - ' || (
    SELECT cliCob.cacerazsoc FROM apedpro pedCob
    JOIN aclient cliCob ON pedCob.fappcodcli = cliCob.pacecodcli
    WHERE pedCob.fappcodpag = pag.papgcodpag LIMIT 1), '')
  END`;

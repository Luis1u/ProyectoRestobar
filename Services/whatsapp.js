import { bs } from "./formato.js";

// =================================================================
// WHATSAPP PARA LAS ENTREGAS DELIVERY
//
// Apenas el administrador crea un pedido delivery, se arma un mensaje con los
// datos del cliente y se manda al celular del repartidor. Hay 2 formas:
//
//  1) AUTOMÁTICA (API oficial de WhatsApp Business / Meta). Se activa sola
//     si en el archivo ".env" (copia ".env.ejemplo" y complétalo) están:
//         WHATSAPP_TOKEN      token permanente de la API
//         WHATSAPP_PHONE_ID   id del número de WhatsApp Business
//     (npm start y npm run dev leen el .env solos; hay que reiniciar el servidor)
//     Ojo: para escribir a alguien que no te escribió en las últimas 24 horas,
//     WhatsApp exige una "plantilla" aprobada por Meta (ver README de la API).
//
//  2) SEMI-AUTOMÁTICA (sin configurar nada): se prepara un enlace wa.me que abre
//     WhatsApp con el mensaje ya escrito para ese repartidor; el administrador
//     solo toca "Enviar". Es lo que se usa mientras no esté la API.
// =================================================================

const CODIGO_PAIS = "591"; // Bolivia. Cámbialo si el negocio está en otro país
const NOMBRE_NEGOCIO = "RESTOBAR SACUR";

// Deja el celular solo con números y con el código de país:
//   "7123-4567" -> "59171234567"      "+591 71234567" -> "59171234567"
export function normalizarTelefono(telefono) {
  const numeros = String(telefono || "").replace(/\D/g, "");
  return numeros.length <= 8 ? CODIGO_PAIS + numeros : numeros;
}

// Mensaje que recibe el repartidor.
// datos = { codigo, repartidor, cliente, telCliente, direccion, productos[], total, mesero }
export function armarMensajeDelivery(datos) {
  const numeroPedido = String(datos.codigo).replace(/^.*?(\d+)$/, "$1").replace(/^0+/, "");
  const lineasProductos = datos.productos.map((p) => {
    const nota = p.cadpnotdet ? ` (${p.cadpnotdet})` : "";
    return `- ${p.cadpcandet} x ${p.capdnompro}${nota}`;
  });

  return [
    `*${NOMBRE_NEGOCIO} - DELIVERY #${numeroPedido}*`,
    `Hola ${datos.repartidor}, tienes un pedido delivery asignado. El mesero te lo entregará cuando esté listo:`,
    "",
    `*Cliente:* ${datos.cliente}`,
    `*Celular:* ${datos.telCliente || "sin celular"}`,
    `*Dirección:* ${datos.direccion}`,
    "",
    "*Pedido:*",
    ...lineasProductos,
    "",
    `*Total del pedido:* ${bs(datos.total)}`,
    `Mesero a cargo: ${datos.mesero}`
  ].join("\n");
}

// Enlace que abre WhatsApp con el mensaje listo para enviar
export function enlaceWhatsApp(telefono, mensaje) {
  return `https://wa.me/${normalizarTelefono(telefono)}?text=${encodeURIComponent(mensaje)}`;
}

// Intenta enviar el mensaje por la API. Siempre devuelve el enlace como respaldo.
//   { enviado: true,  enlace }                  -> se mandó solo
//   { enviado: false, enlace, motivo }          -> el mesero debe tocar el enlace
export async function enviarWhatsApp(telefono, mensaje) {
  const enlace = enlaceWhatsApp(telefono, mensaje);
  const token = process.env.WHATSAPP_TOKEN;
  const idNumero = process.env.WHATSAPP_PHONE_ID;

  if (!token || !idNumero) {
    return { enviado: false, enlace, motivo: "La API de WhatsApp no está configurada" };
  }

  try {
    const respuesta = await fetch(`https://graph.facebook.com/v20.0/${idNumero}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: normalizarTelefono(telefono),
        type: "text",
        text: { body: mensaje }
      })
    });
    if (!respuesta.ok) {
      const detalle = await respuesta.text();
      console.error("WhatsApp rechazó el mensaje:", detalle);
      return { enviado: false, enlace, motivo: "WhatsApp no aceptó el mensaje automático" };
    }
    return { enviado: true, enlace };
  } catch (error) {
    console.error("No se pudo conectar con WhatsApp:", error);
    return { enviado: false, enlace, motivo: "No se pudo conectar con WhatsApp" };
  }
}

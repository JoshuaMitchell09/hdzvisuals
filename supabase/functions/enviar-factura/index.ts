// Supabase Edge Function: enviar-factura
// Envía una factura o cotización por correo, con el PDF adjunto, desde la cuenta de Gmail del negocio.
// Solo la puede usar una cuenta de administrador (la misma que entra a Contabilidad y Facturas).
//
// Secretos necesarios (Supabase → Edge Functions → Secrets):
//   GMAIL_USER          el correo de Gmail que envía (ej. tunegocio@gmail.com)
//   GMAIL_APP_PASSWORD  una «contraseña de aplicación» de esa cuenta de Google (16 letras), NO la contraseña normal
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const CORREO = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    // 1) Solo administradores
    const auth = req.headers.get("Authorization") ?? "";
    const clave = Deno.env.get("SUPABASE_ANON_KEY") ?? req.headers.get("apikey") ?? "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, clave, { global: { headers: { Authorization: auth } } });
    const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    if (!u?.user) return json({ error: "Iniciá sesión de nuevo para enviar correos." }, 401);
    const { data: esAdmin, error: e1 } = await sb.rpc("es_admin");
    if (e1 || !esAdmin) return json({ error: "Tu cuenta no tiene permiso para enviar facturas." }, 403);

    // 2) Datos del correo
    const { para, asunto, texto, pdf, nombre, responderA } = await req.json();
    if (!CORREO.test(String(para || ""))) return json({ error: "El correo del cliente no es válido." }, 400);
    if (!pdf || String(pdf).length > 12_000_000) return json({ error: "Falta el PDF o es demasiado grande." }, 400);
    const user = Deno.env.get("GMAIL_USER"), pass = Deno.env.get("GMAIL_APP_PASSWORD");
    if (!user || !pass) return json({ error: "Falta configurar GMAIL_USER y GMAIL_APP_PASSWORD en Supabase.", sinConfigurar: true }, 500);

    // 3) Enviar por Gmail (puerto 465)
    const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass: pass.replace(/\s+/g, "") } });
    const info = await t.sendMail({
      from: { name: "HDZVisuals", address: user },
      to: String(para).trim(),
      replyTo: CORREO.test(String(responderA || "")) ? responderA : undefined,
      subject: String(asunto || "Factura · HDZVisuals").slice(0, 200),
      text: String(texto || "").slice(0, 20000),
      attachments: [{ filename: String(nombre || "factura.pdf").replace(/[\\/:*?"<>|]/g, ""), content: String(pdf), encoding: "base64", contentType: "application/pdf" }],
    });
    return json({ ok: true, id: info.messageId });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/Invalid login|Username and Password not accepted|535/i.test(msg)) return json({ error: "Gmail rechazó el usuario o la contraseña de aplicación. Revisá GMAIL_USER y GMAIL_APP_PASSWORD." }, 502);
    return json({ error: msg }, 500);
  }
});

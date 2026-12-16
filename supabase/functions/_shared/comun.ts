// Utilidades compartidas por las funciones de la app
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

// Cliente que actúa como el alumno: respeta las políticas RLS
export async function userClient(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data, error } = await sb.auth.getUser(auth.replace("Bearer ", ""));
  if (error || !data.user) throw new HttpError(401, "Sesión no válida");
  return { sb, user: data.user };
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function manejar(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try {
      return await fn(req);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      console.error(e);
      return json({ error: (e as Error).message ?? "Error" }, status);
    }
  };
}

// ---------- IA: Gemini (gratis) si hay GEMINI_API_KEY; si no, Claude ----------
export const PROVEEDOR = Deno.env.get("GEMINI_API_KEY") ? "gemini" : "claude";
export const MODELO = Deno.env.get("IA_MODEL") ??
  (PROVEEDOR === "gemini" ? "gemini-3.8-flash" : Deno.env.get("CLAUDE_MODEL") ?? "claude-sonnet-5-5");

// Traduce una petición en formato Claude a Gemini y devuelve la respuesta en formato Claude
async function gemini(body: any) {
  const parte = (b: any) =>
    b.type === "text" ? { text: b.text }
    : b.type === "document" || b.type === "image" || b.type === "video"
      ? { inlineData: { mimeType: b.source.media_type, data: b.source.data } }
    : b.type === "youtube" ? { fileData: { fileUri: b.url } }
    : b.type === "remoto" ? { fileData: { fileUri: b.uri, mimeType: b.mime } }
    : null;
  const contents = (body.messages ?? []).map((m: any) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: typeof m.content === "string" ? [{ text: m.content }] : m.content.map(parte).filter(Boolean),
  }));
  const peticion = JSON.stringify({
    systemInstruction: body.system ? { parts: [{ text: body.system }] } : undefined,
    contents,
    generationConfig: { maxOutputTokens: body.max_tokens },
  });
  // Si Gemini está saturado, reintenta con esperas crecientes y, al final, con un modelo de respaldo
  const respaldo = Deno.env.get("IA_MODEL_RESPALDO") ?? "gemini-2.5-flash";
  const intentos = [[MODELO, 0], [MODELO, 6000], [MODELO, 15000], [respaldo, 5000], [respaldo, 20000]] as const;
  let data: any = null;
  let ultimo = "";
  for (const [modelo, espera] of intentos) {
    if (espera) await new Promise((r) => setTimeout(r, espera));
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": Deno.env.get("GEMINI_API_KEY")!, "content-type": "application/json" },
      body: peticion,
    });
    data = await r.json().catch(() => ({}));
    if (r.ok) break;
    ultimo = data?.error?.message ?? String(r.status);
    // Solo se reintenta si el problema es temporal (saturación o límite por minuto)
    if (![429, 500, 503, 504].includes(r.status) && !(modelo === respaldo && r.status === 404)) {
      throw new Error(`Gemini: ${ultimo}`);
    }
    data = null;
  }
  if (!data) {
    throw new Error("La IA de Google está saturada ahora mismo o has llegado al límite gratuito. Espera unos minutos y pulsa «Volver a generarlo».");
  }
  const texto = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
  if (!texto) throw new Error("La IA no devolvió respuesta (puede que se haya alcanzado el límite gratuito de hoy)");
  return { content: [{ type: "text", text: texto }] };
}

export async function claude(body: Record<string, unknown>) {
  if (PROVEEDOR === "gemini") return gemini(body);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new HttpError(500, "Falta el secreto GEMINI_API_KEY en Supabase");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: MODELO, ...body }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(`Claude: ${data?.error?.message ?? r.status}`);
  return data;
}

export function textoDe(respuesta: any): string {
  return (respuesta.content ?? [])
    .filter((b: any) => b.type === "text")
    .map((b: any) => b.text)
    .join("");
}

export function extraerJSON(texto: string): any {
  const bloque = texto.match(/```json\s*([\s\S]*?)```/);
  const crudo = bloque ? bloque[1] : texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1);
  return JSON.parse(crudo);
}

export const NIVELES: Record<string, string> = {
  aprobado:
    "Nivel APROBADO: lo imprescindible para superar el examen. Conceptos y definiciones clave, esquemas claros, lo que más se pregunta. Conciso y directo.",
  notable:
    "Nivel NOTABLE: dominio completo del temario. Explica relaciones entre conceptos, mecanismos, datos y valores de referencia importantes, y ejemplos aplicados a la actividad física y el deporte.",
  matricula:
    "Nivel MATRÍCULA DE HONOR: dominio experto. Todo lo de notable más matices, excepciones, evidencia científica, comparación entre modelos o autores, aplicaciones prácticas en entrenamiento y salud, conexiones con otras asignaturas del grado y pensamiento crítico.",
};

// Recorta el material de los archivos para no exceder el contexto
export function recortar(texto: string, max = 300_000) {
  return texto.length > max ? texto.slice(0, max) + "\n[…texto recortado…]" : texto;
}

// ---------- Cifrado del token del campus (AES-GCM) ----------
async function clave(): Promise<CryptoKey> {
  const base = Deno.env.get("CAMPUS_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(base));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function cifrar(texto: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await clave(), new TextEncoder().encode(texto)),
  );
  const todo = new Uint8Array(iv.length + ct.length);
  todo.set(iv);
  todo.set(ct, iv.length);
  return btoa(String.fromCharCode(...todo));
}

export async function descifrar(b64: string) {
  const todo = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: todo.slice(0, 12) }, await clave(), todo.slice(12));
  return new TextDecoder().decode(pt);
}

export function aBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Sube un archivo (PDF, imagen o vídeo) a Gemini sin convertirlo a base64: gasta muy poca CPU
export async function subirAGemini(blob: Blob, mime: string, nombre: string) {
  const key = Deno.env.get("GEMINI_API_KEY")!;
  const inicio = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
    method: "POST",
    headers: {
      "x-goog-api-key": key,
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(blob.size),
      "X-Goog-Upload-Header-Content-Type": mime,
      "content-type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: nombre.slice(0, 100) } }),
  });
  const url = inicio.headers.get("x-goog-upload-url");
  if (!url) throw new Error(`Gemini no aceptó el archivo «${nombre}»`);
  const subida = await fetch(url, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: blob,
  });
  let { file } = await subida.json();
  // Los vídeos tardan unos segundos en procesarse
  for (let i = 0; i < 40 && file?.state === "PROCESSING"; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    file = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/${file.name}`, { headers: { "x-goog-api-key": key } })).json();
  }
  if (!file?.uri || file.state === "FAILED") throw new Error(`Gemini no pudo procesar «${nombre}»`);
  return { type: "remoto", uri: file.uri, mime: file.mimeType || mime };
}

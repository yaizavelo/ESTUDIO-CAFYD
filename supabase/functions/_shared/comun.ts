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

// ---------- Claude ----------
export const MODELO = Deno.env.get("CLAUDE_MODEL") ?? "claude-sonnet-5-5";

export async function claude(body: Record<string, unknown>) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new HttpError(500, "Falta el secreto ANTHROPIC_API_KEY en Supabase");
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

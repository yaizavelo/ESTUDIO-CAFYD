// Profesor virtual: responde preguntas sobre un material, citando de dónde sale cada idea
import { adminClient, claude, HttpError, json, manejar, NIVELES, recortar, textoDe, userClient } from "../_shared/comun.ts";

Deno.serve(manejar(async (req) => {
  const { sb } = await userClient(req);
  let { material_id, conversacion_id, mensaje } = await req.json();
  if (!mensaje?.trim()) throw new HttpError(400, "Escribe una pregunta");

  const { data: material } = await sb.from("materiales")
    .select("id, titulo, tipo, contenido, nivel_preparacion, matriculas(asignaturas(nombre, curso)), material_archivo(archivos(nombre, texto_extraido))")
    .eq("id", material_id).single();
  if (!material) throw new HttpError(404, "Material no encontrado");

  const admin = adminClient();
  if (!conversacion_id) {
    const { data: conv, error } = await sb.from("conversaciones")
      .insert({ material_id, titulo: mensaje.slice(0, 60) }).select().single();
    if (error) throw error;
    conversacion_id = conv.id;
  }
  const { data: previos } = await sb.from("mensajes")
    .select("rol, contenido").eq("conversacion_id", conversacion_id).order("fecha").limit(20);

  const asig = (material as any).matriculas.asignaturas;
  let contexto = `=== MATERIAL: ${material.titulo} ===\n${material.contenido ?? ""}`;
  for (const ma of (material as any).material_archivo ?? []) {
    if (ma.archivos?.texto_extraido) contexto += `\n\n=== ARCHIVO: ${ma.archivos.nombre} ===\n${ma.archivos.texto_extraido}`;
  }

  const historial = (previos ?? []).map((m) => ({ role: m.rol === "alumno" ? "user" : "assistant", content: m.contenido }));
  const resp = await claude({
    max_tokens: 2000,
    system: `Eres el profesor virtual de ${asig.nombre} (${asig.curso}.º del Grado en CAFD, UDC). Respondes en español, claro y riguroso, como en una tutoría.
REGLAS:
1. Básate SOLO en el material y archivos del alumno que tienes abajo. Al final de la respuesta escribe una línea "FUENTES: " con el nombre del archivo o la sección de los apuntes de donde sale (separados por ";").
2. Si la respuesta no está en sus materiales, dilo claramente ("Esto no aparece en tus apuntes") y, si puedes, da una explicación general marcada como "Fuera de tus apuntes". Nunca inventes datos, autores ni referencias.
3. Adapta la profundidad: ${NIVELES[material.nivel_preparacion]}
4. Si ayuda, termina con una pregunta corta para comprobar que lo ha entendido.

${recortar(contexto, 250_000)}`,
    messages: [...historial, { role: "user", content: mensaje }],
  });

  let respuesta = textoDe(resp).trim();
  let fuentes: string[] = [];
  const m = respuesta.match(/\n?FUENTES:\s*(.+)\s*$/i);
  if (m) {
    fuentes = m[1].split(";").map((s) => s.trim()).filter(Boolean);
    respuesta = respuesta.slice(0, m.index).trim();
  }

  await admin.from("mensajes").insert([
    { conversacion_id, rol: "alumno", contenido: mensaje },
    { conversacion_id, rol: "profesor", contenido: respuesta, fuentes_citadas: fuentes },
  ]);
  return json({ conversacion_id, respuesta, fuentes });
}));

// Corrige un intento: test automáticamente y desarrollo con IA según la respuesta modelo
import { adminClient, claude, extraerJSON, HttpError, json, manejar, NIVELES, textoDe, userClient } from "../_shared/comun.ts";

Deno.serve(manejar(async (req) => {
  const { sb } = await userClient(req);
  const { material_id, respuestas, tiempo } = await req.json();

  const { data: material } = await sb.from("materiales")
    .select("id, tipo, nivel_preparacion").eq("id", material_id).single();
  if (!material) throw new HttpError(404, "Material no encontrado");
  const { data: preguntas } = await sb.from("preguntas")
    .select("id, enunciado, tipo, respuesta_modelo, explicacion, opciones(id, texto, es_correcta)")
    .eq("material_id", material_id).order("orden");
  if (!preguntas?.length) throw new HttpError(400, "Sin preguntas");

  const dadas = new Map<string, string>((respuestas ?? []).map((r: any) => [r.pregunta_id, r.respuesta_dada ?? ""]));
  const resultado: any[] = [];

  if (material.tipo === "test") {
    for (const p of preguntas) {
      const elegida = dadas.get(p.id) ?? "";
      const correcta = (p.opciones as any[]).find((o) => o.es_correcta);
      const ok = !!correcta && elegida === correcta.id;
      resultado.push({ pregunta_id: p.id, respuesta_dada: elegida, es_correcta: ok, puntuacion: ok ? 10 : 0, correccion_ia: p.explicacion });
    }
  } else {
    const lista = preguntas.map((p, i) => ({
      i, enunciado: p.enunciado, respuesta_modelo: p.respuesta_modelo, criterios: p.explicacion,
      respuesta_alumno: dadas.get(p.id) || "(sin responder)",
    }));
    const resp = await claude({
      max_tokens: 6000,
      system: `Eres un profesor del Grado en CAFD de la UDC corrigiendo un examen de desarrollo. Sé justo y exigente. ${NIVELES[material.nivel_preparacion]}
Puntúa cada respuesta de 0 a 10 comparándola con la respuesta modelo y los criterios. En la corrección (máx. 5 frases) di qué está bien, qué falta y cómo subir nota.`,
      messages: [{
        role: "user",
        content: `Corrige estas respuestas:\n${JSON.stringify(lista)}\n\nDevuelve SOLO \`\`\`json {"correcciones":[{"i":0,"puntuacion":7.5,"correccion":""}]}`,
      }],
    });
    const { correcciones } = extraerJSON(textoDe(resp));
    for (const c of correcciones ?? []) {
      const p = preguntas[c.i];
      if (!p) continue;
      const nota = Math.max(0, Math.min(10, Number(c.puntuacion) || 0));
      resultado.push({ pregunta_id: p.id, respuesta_dada: dadas.get(p.id) ?? "", es_correcta: nota >= 5, puntuacion: nota, correccion_ia: c.correccion });
    }
  }

  const nota = resultado.reduce((s, r) => s + r.puntuacion, 0) / preguntas.length;
  const admin = adminClient();
  const { data: intento, error } = await admin.from("intentos")
    .insert({ material_id, nota: Math.round(nota * 100) / 100, tiempo_empleado: tiempo ?? null })
    .select().single();
  if (error) throw error;
  await admin.from("respuestas").insert(resultado.map((r) => ({ ...r, intento_id: intento.id })));
  return json({ intento_id: intento.id, nota: intento.nota, resultado });
}));

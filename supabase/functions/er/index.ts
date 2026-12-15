// Ejercicios de modelos entidad-relación: crear (desde enunciado, archivo, vídeo o tema) y corregir
import {
  aBase64, adminClient, claude, extraerJSON, HttpError, json, manejar, NIVELES, recortar, textoDe, userClient,
} from "../_shared/comun.ts";

const FORMATO = `Formato del modelo (JSON):
{"entidades":[{"id":"e1","nombre":"ALUMNO","x":40,"y":40,"debil":false,
   "atributos":[{"nombre":"dni","pk":true},{"nombre":"telefono","multivaluado":true},{"nombre":"edad","derivado":true}]}],
 "relaciones":[{"id":"r1","nombre":"MATRICULA","entidades":["e1","e2"],"cardinalidades":["(0,N)","(1,N)"],
   "atributos":[{"nombre":"nota"}]}]}
Reglas: notación de Chen con (mín,máx); "cardinalidades[i]" es la participación de "entidades[i]" en la relación
y solo puede ser "(0,1)", "(1,1)", "(0,N)" o "(1,N)". Solo relaciones binarias (una reflexiva repite la entidad).
Las jerarquías (generalización) se representan con una relación llamada ES_UN. Nombres de entidades y relaciones en
MAYÚSCULAS y atributos en minúsculas_con_guiones_bajos. Coloca las entidades en una cuadrícula legible
(x entre 40 y 1300, y entre 40 y 800, al menos 320 de separación horizontal y 260 vertical) para que no se solapen.`;

const COMPLEJIDAD: Record<string, string> = {
  aprobado: "3–4 entidades, relaciones 1:N y alguna N:M sencilla.",
  notable: "5–7 entidades, incluye N:M con atributos propios, alguna participación obligatoria y algún atributo multivaluado o derivado.",
  matricula: "7–10 entidades, incluye entidad débil, relación reflexiva o jerarquía ES_UN, N:M con atributos y restricciones sutiles que obliguen a razonar.",
};

Deno.serve(manejar(async (req) => {
  const { sb } = await userClient(req);
  const body = await req.json();

  if (body.accion === "crear") {
    const { matricula_id, nivel, origen, texto, archivo_id, url_video } = body;
    if (!NIVELES[nivel]) throw new HttpError(400, "Nivel no válido");
    const { data: mat } = await sb.from("matriculas").select("id, asignaturas(nombre)").eq("id", matricula_id).single();
    if (!mat) throw new HttpError(404, "Asignatura no encontrada");

    const bloques: any[] = [];
    let tarea = "";
    if (origen === "texto") {
      if (!texto?.trim()) throw new HttpError(400, "Escribe o pega el enunciado");
      bloques.push({ type: "text", text: `ENUNCIADO DEL ALUMNO:\n${texto}` });
      tarea = "Resuelve este enunciado. En \"enunciado\" devuelve el mismo texto, solo con formato Markdown limpio (sin cambiar su contenido).";
    } else if (origen === "tema") {
      if (!texto?.trim()) throw new HttpError(400, "Indica un tema o contexto");
      tarea = `Inventa un enunciado de examen original sobre este contexto: «${texto}». Después resuélvelo.`;
    } else if (origen === "video") {
      if (!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(url_video ?? "")) throw new HttpError(400, "Pega un enlace de YouTube válido");
      bloques.push({ type: "youtube", url: url_video });
      tarea = "Mira el vídeo. Si plantea un ejercicio de modelo E-R, úsalo como enunciado; si explica teoría o un caso real, crea un enunciado de examen basado en él. Después resuélvelo.";
    } else if (origen === "archivo") {
      const { data: a } = await sb.from("archivos").select("*").eq("id", archivo_id).eq("matricula_id", matricula_id).single();
      if (!a) throw new HttpError(404, "Archivo no encontrado");
      if (a.texto_extraido?.trim()) {
        bloques.push({ type: "text", text: `=== ARCHIVO: ${a.nombre} ===\n${recortar(a.texto_extraido, 200_000)}` });
      } else {
        const { data } = await adminClient().storage.from("archivos").download(a.ruta_storage);
        if (!data) throw new HttpError(400, "No se pudo leer el archivo");
        if (data.size > 19_000_000) throw new HttpError(400, "El archivo es demasiado grande (máx. 19 MB). Para vídeos largos usa YouTube.");
        const tipo = a.tipo_mime || data.type;
        const clase = tipo.includes("pdf") ? "document" : tipo.startsWith("video/") ? "video" : tipo.startsWith("image/") ? "image" : null;
        if (!clase) throw new HttpError(400, "Este tipo de archivo no se puede leer");
        bloques.push({ type: clase, source: { type: "base64", media_type: tipo, data: aBase64(await data.arrayBuffer()) } });
      }
      tarea = "Si el archivo contiene un enunciado de modelo E-R, úsalo tal cual; si es teoría, apuntes o un caso, crea un enunciado de examen nuevo basado en él. Después resuélvelo.";
    } else throw new HttpError(400, "Origen no válido");

    bloques.push({
      type: "text",
      text: `${tarea}
Dificultad: ${COMPLEJIDAD[nivel]}
El enunciado debe parecer de examen de la asignatura «${(mat as any).asignaturas.nombre}» (Grado en CAFD, UDC): un caso realista relacionado con el deporte, la actividad física o la gestión deportiva cuando sea posible, redactado en párrafos y sin dar pistas de la solución.
${FORMATO}
Devuelve SOLO un bloque \`\`\`json con: {"titulo":"","enunciado":"(Markdown)","solucion":{...modelo...},"explicacion":"(Markdown: decisiones de diseño y por qué cada cardinalidad)"}`,
    });

    const resp = await claude({
      max_tokens: 12000,
      system: "Eres profesor de bases de datos y diseño conceptual (modelo entidad-relación, notación de Chen). Respondes en español y con rigor.",
      messages: [{ role: "user", content: bloques }],
    });
    const r = extraerJSON(textoDe(resp));
    if (!r?.solucion?.entidades?.length) throw new Error("La IA no devolvió un modelo válido. Inténtalo de nuevo.");
    r.solucion.explicacion = r.explicacion ?? "";

    const { data: ej, error } = await sb.from("ejercicios_er").insert({
      matricula_id, nivel, origen, titulo: r.titulo || "Ejercicio E-R",
      enunciado: r.enunciado || texto || "", archivo_id: origen === "archivo" ? archivo_id : null,
      url_video: origen === "video" ? url_video : null, solucion: r.solucion,
    }).select("id").single();
    if (error) throw error;
    return json({ id: ej.id });
  }

  if (body.accion === "corregir") {
    const { data: ej } = await sb.from("ejercicios_er").select("*").eq("id", body.ejercicio_id).single();
    if (!ej) throw new HttpError(404, "Ejercicio no encontrado");
    const modelo = body.modelo;
    if (!modelo?.entidades?.length) throw new HttpError(400, "Dibuja al menos una entidad antes de corregir");

    const limpio = (m: any) => ({
      entidades: (m.entidades ?? []).map((e: any) => ({ id: e.id, nombre: e.nombre, debil: !!e.debil, atributos: e.atributos })),
      relaciones: (m.relaciones ?? []).map((r: any) => ({ nombre: r.nombre, entidades: r.entidades, cardinalidades: r.cardinalidades, atributos: r.atributos })),
    });
    const resp = await claude({
      max_tokens: 5000,
      system: `Eres profesor de bases de datos corrigiendo un examen de modelo entidad-relación (notación de Chen, (mín,máx) = participación de cada entidad). ${NIVELES[ej.nivel]}
Sé justo: acepta soluciones alternativas correctas aunque no coincidan con la de referencia (nombres distintos, atributo convertido en entidad si está justificado...). Penaliza errores de cardinalidad, claves primarias que faltan, relaciones o entidades que faltan o sobran, y atributos mal ubicados.`,
      messages: [{
        role: "user",
        content: `ENUNCIADO:\n${ej.enunciado}\n\nSOLUCIÓN DE REFERENCIA:\n${JSON.stringify(limpio(ej.solucion))}\n\nMODELO DEL ALUMNO:\n${JSON.stringify(limpio(modelo))}\n\nDevuelve SOLO \`\`\`json {"nota":7.5,"resumen":"2-3 frases","aciertos":["..."],"errores":[{"elemento":"nombre de la entidad o relación","problema":"...","sugerencia":"..."}]}`,
      }],
    });
    const c = extraerJSON(textoDe(resp));
    const nota = Math.max(0, Math.min(10, Number(c.nota) || 0));
    await sb.from("ejercicios_er").update({ modelo_alumno: modelo, correccion: c, nota, actualizado: new Date().toISOString() }).eq("id", ej.id);
    return json({ nota, correccion: c });
  }

  throw new HttpError(400, "Acción no válida");
}));

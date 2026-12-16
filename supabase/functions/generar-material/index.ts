// Genera apuntes, test, preguntas de desarrollo, flashcards o guion de podcast
// a partir de los archivos del alumno, al nivel elegido, con "pinceladas" citadas.
import {
  adminClient, aBase64, claude, extraerJSON, HttpError, json, manejar, NIVELES, PROVEEDOR, recortar, subirAGemini, textoDe, userClient,
} from "../_shared/comun.ts";

const CANTIDAD: Record<string, Record<string, number>> = {
  test: { aprobado: 15, notable: 25, matricula: 35 },
  desarrollo: { aprobado: 4, notable: 6, matricula: 8 },
  flashcards: { aprobado: 20, notable: 35, matricula: 50 },
};

const FUENTES_INSTR = PROVEEDOR === "gemini"
  ? `
PINCELADAS: añade 2–4 "pinceladas" breves con conocimiento científico consolidado que complemente los archivos y sea útil para el examen. Nunca contradigas los apuntes del profesor. NO inventes referencias, autores ni enlaces: la lista de fuentes debe quedar vacía ([]).`
  : `
PINCELADAS: además del contenido de los archivos, usa la búsqueda web (máximo 3 búsquedas) para añadir 2–4 "pinceladas": datos o ideas complementarias, breves y relevantes para el examen, sacadas de artículos de divulgación o científicos fiables (revistas, universidades, organismos oficiales). Nunca contradigas los apuntes del profesor; si una fuente difiere, indícalo como matiz.
Cada pincelada debe llevar su número de fuente [1], [2]… y al final debes incluir la lista de fuentes usadas.`;

function instrucciones(tipo: string, nivel: string, n: number) {
  switch (tipo) {
    case "apuntes":
      return `Redacta APUNTES DE EXAMEN en Markdown (títulos ##, ###, listas, **negritas** en conceptos clave, tablas cuando ayuden). Organiza por temas siguiendo el orden lógico del temario. Al final añade "## Resumen para el último repaso" con 8–15 puntos.
Marca cada pincelada como una cita: > **Pincelada:** texto [n]
${FUENTES_INSTR}
Formato de salida: primero los apuntes en Markdown; después, una línea con <fuentes> y dentro un JSON [{"n":1,"titulo":"","url":"","tipo":"divulgacion|cientifico","fragmento":"lo que aporta"}] y cierra con </fuentes>.`;
    case "podcast":
      return `Escribe el GUION de un podcast de repaso (8–15 minutos de lectura) entre dos voces: **Ana:** (explica) y **Pablo:** (pregunta, pone ejemplos deportivos y resume). Cada intervención en una línea que empiece por **Ana:** o **Pablo:**. Tono cercano pero riguroso; repite las ideas clave del examen. Introduce las pinceladas de forma natural citando la fuente con [n].
${FUENTES_INSTR}
Formato de salida: el guion; después <fuentes>[JSON como el descrito: n, titulo, url, tipo, fragmento]</fuentes>.`;
    case "test":
      return `Crea ${n} preguntas TIPO TEST de examen universitario con 4 opciones y una sola correcta. Distractores plausibles. Mezcla dificultad 1–3 acorde al nivel. Explica por qué la correcta lo es.
Puedes incluir hasta 2 preguntas basadas en una pincelada; ${FUENTES_INSTR}
Devuelve SOLO un bloque \`\`\`json con: {"preguntas":[{"enunciado":"","opciones":[{"texto":"","correcta":true}],"explicacion":"","dificultad":1,"tema":""}],"fuentes":[{"n":1,"titulo":"","url":"","tipo":"","fragmento":""}]}`;
    case "desarrollo":
      return `Crea ${n} preguntas de DESARROLLO (enunciado y respuesta redactada) como las de un examen del grado. Para cada una da una respuesta modelo de la extensión adecuada al nivel y los criterios de corrección (qué debe aparecer para tener la máxima nota).
${FUENTES_INSTR}
Devuelve SOLO un bloque \`\`\`json con: {"preguntas":[{"enunciado":"","respuesta_modelo":"","explicacion":"criterios de corrección","dificultad":2,"tema":""}],"fuentes":[{"n":1,"titulo":"","url":"","tipo":"","fragmento":""}]}`;
    case "flashcards":
      return `Crea ${n} FLASHCARDS: anverso breve (pregunta, concepto o dato a recordar) y reverso preciso (máx. 3 frases). Cubre todo el temario, priorizando lo más preguntable.
${FUENTES_INSTR}
Devuelve SOLO un bloque \`\`\`json con: {"flashcards":[{"anverso":"","reverso":""}],"fuentes":[{"n":1,"titulo":"","url":"","tipo":"","fragmento":""}]}`;
  }
  throw new HttpError(400, "Tipo de material no válido");
}

Deno.serve(manejar(async (req) => {
  const { sb } = await userClient(req);
  const body = await req.json();
  const { matricula_id, tipo, nivel, titulo, archivo_ids, enfoque } = body;
  if (!NIVELES[nivel]) throw new HttpError(400, "Nivel no válido");
  if (!Array.isArray(archivo_ids) || archivo_ids.length === 0) throw new HttpError(400, "Elige al menos un archivo");

  // RLS garantiza que la matrícula y los archivos son del alumno
  const { data: mat } = await sb.from("matriculas")
    .select("id, asignaturas(nombre, curso)").eq("id", matricula_id).single();
  if (!mat) throw new HttpError(404, "Asignatura no encontrada");
  const { data: archivos } = await sb.from("archivos")
    .select("id, nombre, tipo_mime, ruta_storage, texto_extraido")
    .eq("matricula_id", matricula_id).in("id", archivo_ids);
  if (!archivos?.length) throw new HttpError(400, "No se encontraron los archivos");


  if (body.accion === "planificar") {
    const tipos: string[] = body.tipos ?? [];
    if (!tipos.length) throw new HttpError(400, "Elige al menos un tipo de material");
    const bloquesPlan = await leerArchivos(archivos);
    bloquesPlan.push({
      type: "text",
      text: `Vas a preparar material de estudio de «${(mat as any).asignaturas.nombre}» a nivel ${nivel} con estos archivos.
Tipos pedidos: ${tipos.join(", ")}.
Decide CUÁNTOS materiales de cada tipo hacen falta para cubrir bien el temario y en qué se centra cada uno.
Criterio: si el contenido es corto o de un solo tema, 1 por tipo. Si hay varios temas o mucho contenido, divídelo por temas o bloques lógicos
(por ejemplo, un podcast por tema, un mazo de flashcards por tema, un test por bloque y otro final de repaso general).
Máximo 5 materiales por tipo y 15 en total. Cada uno con un título corto y claro y un "enfoque" que diga exactamente qué parte cubre.
Devuelve SOLO \`\`\`json {"materiales":[{"tipo":"podcast","titulo":"Tema 1 · ...","enfoque":"..."}]}`,
    });
    const resp = await claude({
      max_tokens: 3000,
      system: "Eres un profesor que organiza el estudio de un temario universitario. Respondes en español.",
      messages: [{ role: "user", content: bloquesPlan }],
    });
    const plan = extraerJSON(textoDe(resp));
    const materiales = (plan.materiales ?? []).filter((m: any) => tipos.includes(m.tipo)).slice(0, 15);
    // Si la IA no devuelve nada útil, uno de cada tipo
    return json({ materiales: materiales.length ? materiales : tipos.map((t) => ({ tipo: t, titulo: "", enfoque: "" })) });
  }

  const { data: material, error } = await sb.from("materiales").insert({
    matricula_id, tipo, nivel_preparacion: nivel,
    titulo: titulo || `${tipo[0].toUpperCase() + tipo.slice(1)} · ${(mat as any).asignaturas.nombre}`,
  }).select().single();
  if (error) throw error;
  await sb.from("material_archivo").insert(archivos.map((a) => ({ material_id: material.id, archivo_id: a.id })));

  // La generación sigue en segundo plano; la app escucha el cambio de estado
  // @ts-ignore EdgeRuntime existe en Supabase
  EdgeRuntime.waitUntil(generar(material.id, tipo, nivel, (mat as any).asignaturas, archivos, enfoque));
  return json({ material_id: material.id });
}));

async function generar(materialId: string, tipo: string, nivel: string, asig: any, archivos: any[], enfoque?: string) {
  const admin = adminClient();
  try {
    const bloques = await leerArchivos(archivos);

    const n = CANTIDAD[tipo]?.[nivel] ?? 0;
    const foco = enfoque ? `\nIMPORTANTE: este material es una parte de una serie. Céntrate SOLO en: ${enfoque}. No repitas el resto del temario.\n` : "";
    bloques.push({ type: "text", text: foco + instrucciones(tipo, nivel, n) });

    const resp = await claude({
      max_tokens: 16000,
      system:
        `Eres un profesor experto del Grado en Ciencias de la Actividad Física y del Deporte de la Universidade da Coruña (UDC). ` +
        `Asignatura: ${asig.nombre} (${asig.curso}.º curso). Preparas material de estudio a nivel universitario exigente, en español, ` +
        `basándote SOBRE TODO en los archivos del alumno (apuntes y materiales del profesor). ${NIVELES[nivel]}`,
      ...(PROVEEDOR === "claude" ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }] } : {}),
      messages: [{ role: "user", content: bloques }],
    });

    // URLs que de verdad devolvió la búsqueda: solo aceptamos fuentes de ahí
    const urlsReales = new Set<string>();
    for (const b of resp.content ?? []) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) if (r.url) urlsReales.add(r.url);
      }
    }
    const salida = textoDe(resp);
    let fuentes: any[] = [];

    if (tipo === "apuntes" || tipo === "podcast") {
      const m = salida.match(/<fuentes>([\s\S]*?)<\/fuentes>/);
      if (m) { try { fuentes = JSON.parse(m[1]); } catch { /* sin fuentes */ } }
      const contenido = salida.replace(/<fuentes>[\s\S]*?<\/fuentes>/, "").trim();
      await admin.from("materiales").update({ contenido }).eq("id", materialId);
    } else {
      const data = extraerJSON(salida);
      fuentes = data.fuentes ?? [];
      if (tipo === "flashcards") {
        await admin.from("flashcards").insert(
          (data.flashcards ?? []).map((f: any) => ({ material_id: materialId, anverso: f.anverso, reverso: f.reverso })),
        );
      } else {
        let orden = 0;
        for (const p of data.preguntas ?? []) {
          const { data: preg } = await admin.from("preguntas").insert({
            material_id: materialId, orden: orden++, enunciado: p.enunciado, tipo,
            respuesta_modelo: p.respuesta_modelo ?? null, explicacion: p.explicacion ?? null,
            dificultad: p.dificultad ?? null, tema: p.tema ?? null,
          }).select("id").single();
          if (tipo === "test" && preg) {
            await admin.from("opciones").insert(
              (p.opciones ?? []).map((o: any, i: number) => ({
                pregunta_id: preg.id, orden: i, texto: o.texto, es_correcta: !!o.correcta,
              })),
            );
          }
        }
      }
    }

    // Guardar solo fuentes reales (devueltas por la búsqueda)
    for (const f of fuentes) {
      if (!f?.url || !urlsReales.has(f.url)) continue;
      const { data: fuente } = await admin.from("fuentes_externas")
        .upsert({ titulo: f.titulo ?? f.url, doi_o_url: f.url, tipo: f.tipo === "cientifico" ? "cientifico" : "divulgacion" },
          { onConflict: "doi_o_url" })
        .select("id").single();
      if (fuente) {
        await admin.from("material_fuente").upsert({
          material_id: materialId, fuente_id: fuente.id, fragmento_usado: `[${f.n ?? ""}] ${f.fragmento ?? ""}`.trim(),
        });
      }
    }
    await admin.from("materiales").update({ estado: "listo" }).eq("id", materialId);
  } catch (e) {
    console.error(e);
    await admin.from("materiales").update({ estado: "error", error: (e as Error).message }).eq("id", materialId);
  }
}

// Prepara el contenido de los archivos para la IA (texto o archivo completo)
async function leerArchivos(archivos: any[]) {
  const admin = adminClient();
  const bloques: any[] = [];
  let texto = "";
  for (const a of archivos) {
    if (a.texto_extraido?.trim()) {
      texto += `\n\n=== ARCHIVO: ${a.nombre} ===\n${a.texto_extraido}`;
    } else if (/pdf|image\/(png|jpe?g|gif|webp)|video\//.test(a.tipo_mime ?? "")) {
      const esVideo = a.tipo_mime.startsWith("video/");
      if (esVideo && PROVEEDOR !== "gemini") continue; // solo Gemini entiende vídeo
      const { data } = await admin.storage.from("archivos").download(a.ruta_storage);
      if (data && PROVEEDOR === "gemini") {
        bloques.push(await subirAGemini(data, a.tipo_mime, a.nombre));
      } else if (data && data.size < 25_000_000) {
        const b64 = aBase64(await data.arrayBuffer());
        bloques.push(a.tipo_mime.includes("pdf")
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 }, title: a.nombre }
          : { type: esVideo ? "video" : "image", source: { type: "base64", media_type: a.tipo_mime, data: b64 } });
      }
    }
  }
  if (texto) bloques.unshift({ type: "text", text: recortar(texto) });
  if (!bloques.length) throw new Error("No se pudo leer el contenido de los archivos");
  return bloques;
}

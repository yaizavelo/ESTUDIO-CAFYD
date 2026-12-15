// Conexión con el campus virtual de la UDC (Moodle / Open LMS).
// Nunca guardamos la contraseña: se cambia por un token que se guarda cifrado.
import { adminClient, cifrar, descifrar, HttpError, json, manejar, userClient } from "../_shared/comun.ts";

// La UDC tiene dos Moodle: moodle.udc.es (grados) y udconline.udc.gal. Se prueban los dos.
const SITIOS = Deno.env.get("MOODLE_URL")
  ? [Deno.env.get("MOODLE_URL")!.replace(/\/$/, "")]
  : ["https://moodle.udc.es", "https://udconline.udc.gal"];

type Acceso = { base: string; token: string };

async function ws({ base, token }: Acceso, funcion: string, params: Record<string, string | number> = {}) {
  const body = new URLSearchParams({ wstoken: token, wsfunction: funcion, moodlewsrestformat: "json" });
  for (const [k, v] of Object.entries(params)) body.set(k, String(v));
  const r = await fetch(`${base}/webservice/rest/server.php`, { method: "POST", body });
  const data = await r.json();
  if (data?.exception) throw new HttpError(400, `Campus virtual: ${data.message}`);
  return data;
}

function clasificar(nombre: string, modname: string) {
  const n = nombre.toLowerCase();
  if (/bibliograf|referencias|manual/.test(n)) return "bibliografia";
  if (/infograf|esquema|póster|poster|mapa conceptual/.test(n)) return "infografia";
  if (/lectura|voluntari|art[ií]culo|paper|ampliaci/.test(n)) return "lectura";
  if (modname === "url") return "enlace";
  return "archivo";
}

Deno.serve(manejar(async (req) => {
  const { sb, user } = await userClient(req);
  const admin = adminClient();
  const body = await req.json();

  async function miToken(): Promise<Acceso> {
    const { data } = await admin.from("credenciales_campus").select("token_cifrado").eq("usuario_id", user.id).maybeSingle();
    if (!data) throw new HttpError(400, "Primero conecta tu cuenta del campus virtual en Perfil");
    const texto = await descifrar(data.token_cifrado);
    try { return JSON.parse(texto); } catch { return { base: SITIOS[0], token: texto }; }
  }

  switch (body.accion) {
    case "conectar": {
      const errores: string[] = [];
      for (const base of SITIOS) {
        try {
          let token: string = body.token?.trim();
          if (!token) {
            // Intercambio usuario/contraseña -> token (la contraseña no se guarda)
            const r = await fetch(`${base}/login/token.php`, {
              method: "POST",
              body: new URLSearchParams({ username: body.usuario ?? "", password: body.contrasena ?? "", service: "moodle_mobile_app" }),
            });
            const d = await r.json();
            if (!d.token) throw new HttpError(400, d.error ?? "Usuario o contraseña no válidos");
            token = d.token;
          }
          const acceso = { base, token };
          const info = await ws(acceso, "core_webservice_get_site_info");
          await admin.from("credenciales_campus").upsert({ usuario_id: user.id, token_cifrado: await cifrar(JSON.stringify(acceso)), actualizado: new Date().toISOString() });
          await admin.from("perfiles").update({ campus_conectado: true, id_campus_virtual: info.userid }).eq("id", user.id);
          return json({ ok: true, nombre: info.fullname, sitio: base });
        } catch (e) {
          errores.push(`${new URL(base).host} → ${(e as Error).message.replace("Campus virtual: ", "")}`);
        }
      }
      throw new HttpError(400, `No se pudo conectar. ${errores.join(" | ")}`);
    }
    case "desconectar": {
      await admin.from("credenciales_campus").delete().eq("usuario_id", user.id);
      await admin.from("perfiles").update({ campus_conectado: false }).eq("id", user.id);
      return json({ ok: true });
    }
    case "cursos": {
      const token = await miToken();
      const info = await ws(token, "core_webservice_get_site_info");
      const cursos = await ws(token, "core_enrol_get_users_courses", { userid: info.userid });
      return json({ cursos: (cursos ?? []).map((c: any) => ({ id: c.id, nombre: c.fullname, corto: c.shortname })) });
    }
    case "sincronizar": {
      const { data: asig } = await sb.from("asignaturas").select("id, id_curso_moodle").eq("id", body.asignatura_id).single();
      if (!asig?.id_curso_moodle) throw new HttpError(400, "Vincula primero la asignatura con su curso del campus");
      const token = await miToken();
      const secciones = await ws(token, "core_course_get_contents", { courseid: asig.id_curso_moodle });
      const filas: any[] = [];
      for (const s of secciones ?? []) {
        for (const m of s.modules ?? []) {
          if (!["resource", "url", "folder", "page", "book"].includes(m.modname)) continue;
          const ficheros = (m.contents ?? []).filter((c: any) => c.type === "file" || c.type === "url");
          const lista = ficheros.length ? ficheros : [{ fileurl: m.url, filename: null, type: "url" }];
          for (const f of lista) {
            const tipo = clasificar(`${m.name} ${s.name}`, m.modname);
            filas.push({
              asignatura_id: asig.id, usuario_id: user.id, id_moodle: m.id,
              tipo: f.type === "url" && m.modname === "url" ? "enlace" : tipo,
              titulo: ficheros.length > 1 ? `${m.name} · ${f.filename}` : m.name,
              url_moodle: f.fileurl, nombre_fichero: f.filename,
              destacado: /bibliograf|recomend|obligatori|imprescindible|destacad|importante/.test(`${m.name}`.toLowerCase()),
              fecha_sincronizacion: new Date().toISOString(),
            });
          }
        }
      }
      if (filas.length) {
        const { error } = await admin.from("recursos_campus")
          .upsert(filas, { onConflict: "usuario_id,asignatura_id,id_moodle,url_moodle" });
        if (error) throw error;
      }
      return json({ total: filas.length });
    }
    case "importar": {
      // Copia un archivo del campus al espacio privado del alumno
      const { data: rec } = await sb.from("recursos_campus").select("*").eq("id", body.recurso_id).single();
      const { data: mat } = await sb.from("matriculas").select("id").eq("id", body.matricula_id).single();
      if (!rec || !mat) throw new HttpError(404, "No encontrado");
      if (!rec.nombre_fichero) throw new HttpError(400, "Este recurso es un enlace, no un archivo");
      const token = await miToken();
      const url = new URL(rec.url_moodle);
      url.searchParams.set("token", token.token);
      const r = await fetch(url);
      if (!r.ok) throw new HttpError(400, "No se pudo descargar el archivo del campus");
      const blob = await r.blob();
      const ruta = `${user.id}/${mat.id}/campus-${crypto.randomUUID()}-${rec.nombre_fichero.replace(/[^\w.\-]/g, "_")}`;
      const { error: e1 } = await admin.storage.from("archivos").upload(ruta, blob, { contentType: blob.type || undefined });
      if (e1) throw e1;
      const { data: archivo, error: e2 } = await admin.from("archivos").insert({
        matricula_id: mat.id, recurso_id: rec.id, nombre: rec.nombre_fichero,
        tipo_mime: blob.type || null, ruta_storage: ruta, origen: "campus",
      }).select().single();
      if (e2) throw e2;
      return json({ archivo });
    }
  }
  throw new HttpError(400, "Acción no válida");
}));

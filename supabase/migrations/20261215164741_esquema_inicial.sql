create schema if not exists private;

create type public.nivel as enum ('aprobado','notable','matricula');
create type public.tipo_material as enum ('apuntes','test','desarrollo','podcast','flashcards');
create type public.estado_material as enum ('generando','listo','error');

-- TITULACIÓN
create table public.titulaciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  universidad text not null default 'UDC',
  centro text
);
insert into public.titulaciones (nombre, universidad, centro)
values ('Grado en Ciencias de la Actividad Física y del Deporte','UDC','INEF Galicia');

-- USUARIO (perfil ligado a auth.users)
create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email_udc text not null unique,
  nombre text,
  apellidos text,
  curso_actual smallint check (curso_actual between 1 and 4),
  id_campus_virtual bigint,
  campus_conectado boolean not null default false,
  fecha_alta timestamptz not null default now()
);

-- (Sin uso: sustituida por public.credenciales_campus en la migración siguiente)
create table private.credenciales_campus (
  usuario_id uuid primary key references auth.users(id) on delete cascade,
  token_cifrado text not null,
  actualizado timestamptz not null default now()
);

-- ASIGNATURA
create table public.asignaturas (
  id uuid primary key default gen_random_uuid(),
  titulacion_id uuid not null references public.titulaciones(id),
  codigo_udc text,
  nombre text not null,
  curso smallint not null check (curso between 1 and 4),
  cuatrimestre smallint check (cuatrimestre between 1 and 2),
  creditos_ects numeric(4,1),
  id_curso_moodle bigint,
  creada_por uuid references auth.users(id) on delete set null default auth.uid(),
  creada_en timestamptz not null default now()
);
create index on public.asignaturas (curso);

-- MATRÍCULA
create table public.matriculas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  asignatura_id uuid not null references public.asignaturas(id) on delete cascade,
  curso_academico text not null default '2026/27',
  nivel_objetivo public.nivel not null default 'notable',
  fecha_examen date,
  creada_en timestamptz not null default now(),
  unique (usuario_id, asignatura_id)
);
create index on public.matriculas (asignatura_id);

-- RECURSO_CAMPUS (privado por alumno)
create table public.recursos_campus (
  id uuid primary key default gen_random_uuid(),
  asignatura_id uuid not null references public.asignaturas(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  id_moodle bigint,
  tipo text not null check (tipo in ('bibliografia','infografia','lectura','archivo','enlace')),
  titulo text not null,
  url_moodle text,
  nombre_fichero text,
  destacado boolean not null default false,
  fecha_sincronizacion timestamptz not null default now(),
  unique (usuario_id, asignatura_id, id_moodle, url_moodle)
);
create index on public.recursos_campus (usuario_id, asignatura_id);

-- ARCHIVO
create table public.archivos (
  id uuid primary key default gen_random_uuid(),
  matricula_id uuid not null references public.matriculas(id) on delete cascade,
  recurso_id uuid references public.recursos_campus(id) on delete set null,
  nombre text not null,
  tipo_mime text,
  ruta_storage text not null,
  origen text not null default 'subido' check (origen in ('subido','campus')),
  texto_extraido text,
  fecha_subida timestamptz not null default now()
);
create index on public.archivos (matricula_id);
create index on public.archivos (recurso_id);

-- FUENTE_EXTERNA
create table public.fuentes_externas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  autores text,
  doi_o_url text not null unique,
  tipo text not null default 'divulgacion' check (tipo in ('divulgacion','cientifico','campus')),
  fecha_consulta timestamptz not null default now()
);

-- MATERIAL
create table public.materiales (
  id uuid primary key default gen_random_uuid(),
  matricula_id uuid not null references public.matriculas(id) on delete cascade,
  tipo public.tipo_material not null,
  titulo text not null,
  nivel_preparacion public.nivel not null,
  contenido text,
  estado public.estado_material not null default 'generando',
  error text,
  version integer not null default 1,
  fecha_creacion timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index on public.materiales (matricula_id);

create table public.material_archivo (
  material_id uuid references public.materiales(id) on delete cascade,
  archivo_id uuid references public.archivos(id) on delete cascade,
  primary key (material_id, archivo_id)
);
create index on public.material_archivo (archivo_id);

create table public.material_fuente (
  material_id uuid references public.materiales(id) on delete cascade,
  fuente_id uuid references public.fuentes_externas(id) on delete cascade,
  fragmento_usado text,
  primary key (material_id, fuente_id)
);
create index on public.material_fuente (fuente_id);

-- PREGUNTA / OPCIÓN
create table public.preguntas (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materiales(id) on delete cascade,
  orden integer not null default 0,
  enunciado text not null,
  tipo text not null check (tipo in ('test','desarrollo')),
  respuesta_modelo text,
  explicacion text,
  dificultad smallint check (dificultad between 1 and 3),
  tema text
);
create index on public.preguntas (material_id);

create table public.opciones (
  id uuid primary key default gen_random_uuid(),
  pregunta_id uuid not null references public.preguntas(id) on delete cascade,
  orden integer not null default 0,
  texto text not null,
  es_correcta boolean not null default false
);
create index on public.opciones (pregunta_id);

-- FLASHCARD
create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materiales(id) on delete cascade,
  anverso text not null,
  reverso text not null,
  caja_repaso smallint not null default 1 check (caja_repaso between 1 and 5),
  proximo_repaso date not null default current_date
);
create index on public.flashcards (material_id);

-- INTENTO / RESPUESTA
create table public.intentos (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materiales(id) on delete cascade,
  fecha timestamptz not null default now(),
  nota numeric(4,2),
  tiempo_empleado integer
);
create index on public.intentos (material_id);

create table public.respuestas (
  id uuid primary key default gen_random_uuid(),
  intento_id uuid not null references public.intentos(id) on delete cascade,
  pregunta_id uuid not null references public.preguntas(id) on delete cascade,
  respuesta_dada text,
  es_correcta boolean,
  puntuacion numeric(4,2),
  correccion_ia text
);
create index on public.respuestas (intento_id);
create index on public.respuestas (pregunta_id);

-- CONVERSACIÓN / MENSAJE (profesor virtual)
create table public.conversaciones (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materiales(id) on delete cascade,
  titulo text,
  fecha_inicio timestamptz not null default now()
);
create index on public.conversaciones (material_id);

create table public.mensajes (
  id uuid primary key default gen_random_uuid(),
  conversacion_id uuid not null references public.conversaciones(id) on delete cascade,
  rol text not null check (rol in ('alumno','profesor')),
  contenido text not null,
  fuentes_citadas jsonb,
  fecha timestamptz not null default now()
);
create index on public.mensajes (conversacion_id);

-- ===== Funciones de propiedad (para RLS) =====
create function private.es_mi_matricula(mid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.matriculas m where m.id = mid and m.usuario_id = (select auth.uid()));
$$;
create function private.es_mi_material(mid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.materiales x join public.matriculas m on m.id = x.matricula_id
                 where x.id = mid and m.usuario_id = (select auth.uid()));
$$;
grant usage on schema private to authenticated;
grant execute on function private.es_mi_matricula(uuid), private.es_mi_material(uuid) to authenticated;

-- ===== RLS =====
alter table public.titulaciones enable row level security;
alter table public.perfiles enable row level security;
alter table private.credenciales_campus enable row level security;
alter table public.asignaturas enable row level security;
alter table public.matriculas enable row level security;
alter table public.recursos_campus enable row level security;
alter table public.archivos enable row level security;
alter table public.fuentes_externas enable row level security;
alter table public.materiales enable row level security;
alter table public.material_archivo enable row level security;
alter table public.material_fuente enable row level security;
alter table public.preguntas enable row level security;
alter table public.opciones enable row level security;
alter table public.flashcards enable row level security;
alter table public.intentos enable row level security;
alter table public.respuestas enable row level security;
alter table public.conversaciones enable row level security;
alter table public.mensajes enable row level security;

create policy "leer titulaciones" on public.titulaciones for select to authenticated using (true);

create policy "mi perfil: leer" on public.perfiles for select to authenticated using (id = (select auth.uid()));
create policy "mi perfil: editar" on public.perfiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "asignaturas: leer" on public.asignaturas for select to authenticated using (true);
create policy "asignaturas: crear" on public.asignaturas for insert to authenticated with check (creada_por = (select auth.uid()));
create policy "asignaturas: editar mías" on public.asignaturas for update to authenticated using (creada_por = (select auth.uid())) with check (creada_por = (select auth.uid()));
create policy "asignaturas: borrar mías" on public.asignaturas for delete to authenticated using (creada_por = (select auth.uid()));

create policy "matriculas: mías" on public.matriculas for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

create policy "recursos: míos" on public.recursos_campus for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

create policy "archivos: míos" on public.archivos for all to authenticated
  using (private.es_mi_matricula(matricula_id)) with check (private.es_mi_matricula(matricula_id));

create policy "fuentes: leer" on public.fuentes_externas for select to authenticated using (true);

create policy "materiales: míos" on public.materiales for all to authenticated
  using (private.es_mi_matricula(matricula_id)) with check (private.es_mi_matricula(matricula_id));

create policy "material_archivo: míos" on public.material_archivo for all to authenticated
  using (private.es_mi_material(material_id)) with check (private.es_mi_material(material_id));
create policy "material_fuente: leer míos" on public.material_fuente for select to authenticated
  using (private.es_mi_material(material_id));

create policy "preguntas: mías" on public.preguntas for all to authenticated
  using (private.es_mi_material(material_id)) with check (private.es_mi_material(material_id));
create policy "opciones: mías" on public.opciones for all to authenticated
  using (exists (select 1 from public.preguntas p where p.id = pregunta_id and private.es_mi_material(p.material_id)))
  with check (exists (select 1 from public.preguntas p where p.id = pregunta_id and private.es_mi_material(p.material_id)));
create policy "flashcards: mías" on public.flashcards for all to authenticated
  using (private.es_mi_material(material_id)) with check (private.es_mi_material(material_id));
create policy "intentos: míos" on public.intentos for all to authenticated
  using (private.es_mi_material(material_id)) with check (private.es_mi_material(material_id));
create policy "respuestas: mías" on public.respuestas for select to authenticated
  using (exists (select 1 from public.intentos i where i.id = intento_id and private.es_mi_material(i.material_id)));
create policy "conversaciones: mías" on public.conversaciones for all to authenticated
  using (private.es_mi_material(material_id)) with check (private.es_mi_material(material_id));
create policy "mensajes: leer míos" on public.mensajes for select to authenticated
  using (exists (select 1 from public.conversaciones c where c.id = conversacion_id and private.es_mi_material(c.material_id)));

-- ===== Alta: solo correos de la UDC =====
create function private.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if lower(new.email) !~ '@(udc\.es|udc\.gal)$' then
    raise exception 'Solo se admiten correos de la UDC (@udc.es o @udc.gal)';
  end if;
  insert into public.perfiles (id, email_udc, nombre)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email,'@',1)));
  return new;
end $$;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function private.nuevo_usuario();

-- updated_at en materiales
create function private.tocar_material() returns trigger language plpgsql set search_path = '' as $$
begin new.actualizado := now(); return new; end $$;
create trigger materiales_actualizado before update on public.materiales
  for each row execute function private.tocar_material();

-- ===== Storage privado =====
insert into storage.buckets (id, name, public, file_size_limit)
values ('archivos','archivos', false, 52428800);

create policy "archivos storage: leer míos" on storage.objects for select to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos storage: subir míos" on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "archivos storage: borrar míos" on storage.objects for delete to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime para ver cuándo termina una generación
alter publication supabase_realtime add table public.materiales;

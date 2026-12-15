create table public.ejercicios_er (
  id uuid primary key default gen_random_uuid(),
  matricula_id uuid not null references public.matriculas(id) on delete cascade,
  titulo text not null,
  enunciado text not null,
  origen text not null default 'texto' check (origen in ('texto','archivo','video','tema')),
  archivo_id uuid references public.archivos(id) on delete set null,
  url_video text,
  nivel public.nivel not null default 'notable',
  solucion jsonb not null,
  modelo_alumno jsonb,
  correccion jsonb,
  nota numeric(4,2),
  fecha_creacion timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index on public.ejercicios_er (matricula_id);
create index on public.ejercicios_er (archivo_id);
alter table public.ejercicios_er enable row level security;
create policy "ejercicios_er: míos" on public.ejercicios_er for all to authenticated
  using (private.es_mi_matricula(matricula_id)) with check (private.es_mi_matricula(matricula_id));

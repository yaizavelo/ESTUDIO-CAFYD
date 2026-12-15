create table public.credenciales_campus (
  usuario_id uuid primary key references auth.users(id) on delete cascade,
  token_cifrado text not null,
  actualizado timestamptz not null default now()
);
-- RLS activado y sin políticas: solo las funciones del servidor (service_role) pueden leerlo
alter table public.credenciales_campus enable row level security;
revoke all on public.credenciales_campus from anon, authenticated;

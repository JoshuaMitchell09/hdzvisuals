-- =====================================================================
-- HDZVisuals — configuración de Supabase
-- Pegá TODO esto en: Supabase → SQL Editor → New query → Run
-- Antes, cambiá TU_CORREO@ejemplo.com por el correo del administrador.
-- =====================================================================

-- 1) Quién puede editar el portafolio
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;  -- nadie la puede leer desde la web

insert into public.admins (email) values ('TU_CORREO@ejemplo.com')
on conflict do nothing;

create or replace function public.es_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 2) Datos del portafolio (categorías, artistas y referencias a archivos)
create table if not exists public.sitio (
  id int primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.sitio enable row level security;

-- Permisos de acceso (los proyectos nuevos de Supabase no los dan automáticamente)
grant usage on schema public to anon, authenticated;
grant select on public.sitio to anon, authenticated;
grant insert, update on public.sitio to authenticated;
grant execute on function public.es_admin() to anon, authenticated;

drop policy if exists "sitio: lectura pública" on public.sitio;
create policy "sitio: lectura pública" on public.sitio
  for select using (true);

drop policy if exists "sitio: admin inserta" on public.sitio;
create policy "sitio: admin inserta" on public.sitio
  for insert to authenticated with check (public.es_admin());

drop policy if exists "sitio: admin edita" on public.sitio;
create policy "sitio: admin edita" on public.sitio
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- 3) Bucket público para fotos y videos (máx. 50 MB por archivo en el plan gratis)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portafolio', 'portafolio', true, 52428800, array['image/*', 'video/*'])
on conflict (id) do update set public = true;

drop policy if exists "portafolio: lectura pública" on storage.objects;
create policy "portafolio: lectura pública" on storage.objects
  for select using (bucket_id = 'portafolio');

drop policy if exists "portafolio: admin sube" on storage.objects;
create policy "portafolio: admin sube" on storage.objects
  for insert to authenticated with check (bucket_id = 'portafolio' and public.es_admin());

drop policy if exists "portafolio: admin actualiza" on storage.objects;
create policy "portafolio: admin actualiza" on storage.objects
  for update to authenticated using (bucket_id = 'portafolio' and public.es_admin());

drop policy if exists "portafolio: admin borra" on storage.objects;
create policy "portafolio: admin borra" on storage.objects
  for delete to authenticated using (bucket_id = 'portafolio' and public.es_admin());

-- 4) Contabilidad PRIVADA: solo el administrador puede leerla o editarla
create table if not exists public.contabilidad (
  id int primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.contabilidad enable row level security;
revoke all on public.contabilidad from anon;
grant select, insert, update on public.contabilidad to authenticated;

drop policy if exists "contabilidad: solo admin lee" on public.contabilidad;
create policy "contabilidad: solo admin lee" on public.contabilidad
  for select to authenticated using (public.es_admin());

drop policy if exists "contabilidad: solo admin inserta" on public.contabilidad;
create policy "contabilidad: solo admin inserta" on public.contabilidad
  for insert to authenticated with check (public.es_admin());

drop policy if exists "contabilidad: solo admin edita" on public.contabilidad;
create policy "contabilidad: solo admin edita" on public.contabilidad
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- 5) Facturas y cotizaciones PRIVADAS: solo el administrador
create table if not exists public.facturas (
  id int primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.facturas enable row level security;
revoke all on public.facturas from anon;
grant select, insert, update on public.facturas to authenticated;

drop policy if exists "facturas: solo admin lee" on public.facturas;
create policy "facturas: solo admin lee" on public.facturas
  for select to authenticated using (public.es_admin());

drop policy if exists "facturas: solo admin inserta" on public.facturas;
create policy "facturas: solo admin inserta" on public.facturas
  for insert to authenticated with check (public.es_admin());

drop policy if exists "facturas: solo admin edita" on public.facturas;
create policy "facturas: solo admin edita" on public.facturas
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- 6) Que Supabase vea las tablas y funciones nuevas de inmediato
notify pgrst, 'reload schema';

-- 7) Estadísticas de visitas: cualquiera puede REGISTRAR una visita, solo el administrador puede LEERLAS
create table if not exists public.visitas (
  id uuid primary key default gen_random_uuid(),
  creado timestamptz not null default now(),
  pagina text not null check (char_length(pagina) <= 120),
  referente text check (char_length(referente) <= 80),
  dispositivo text check (dispositivo in ('movil', 'compu', 'tablet')),
  visitante text check (char_length(visitante) <= 64)
);
create index if not exists visitas_creado_idx on public.visitas (creado desc);
alter table public.visitas enable row level security;
grant insert on public.visitas to anon, authenticated;
grant select on public.visitas to authenticated;

drop policy if exists "visitas: cualquiera registra" on public.visitas;
create policy "visitas: cualquiera registra" on public.visitas
  for insert to anon, authenticated with check (true);

drop policy if exists "visitas: solo admin lee" on public.visitas;
create policy "visitas: solo admin lee" on public.visitas
  for select to authenticated using (public.es_admin());

notify pgrst, 'reload schema';

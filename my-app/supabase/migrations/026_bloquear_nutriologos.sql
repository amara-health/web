-- El supernutriólogo puede bloquear y desbloquear nutriólogos.
-- Un nutriólogo bloqueado no puede usar el sistema: se aplica en la base de datos (no solo en pantalla), así que
-- surte efecto de inmediato aunque tenga la sesión abierta. Sus pacientes y su información NO se tocan.
-- Se puede ejecutar más de una vez sin error.

alter table public.perfiles add column if not exists bloqueado boolean not null default false;
alter table public.perfiles add column if not exists bloqueado_en timestamptz;
alter table public.perfiles add column if not exists motivo_bloqueo text;
alter table public.perfiles drop constraint if exists perfiles_motivo_bloqueo_largo;
alter table public.perfiles add constraint perfiles_motivo_bloqueo_largo check (motivo_bloqueo is null or char_length(motivo_bloqueo) <= 300);

-- ¿La sesión actual es de una cuenta bloqueada?
create or replace function public.cuenta_bloqueada() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select bloqueado from public.perfiles where id = auth.uid()), false);
$$;
revoke all on function public.cuenta_bloqueada() from public, anon;
grant execute on function public.cuenta_bloqueada() to authenticated;

-- Una cuenta bloqueada ya no puede leer su propio perfil. El sistema (que lo lee para saber el rol) la trata como sin acceso,
-- y todas las rutas del servidor que exigen ser nutriólogo la rechazan.
drop policy if exists "perfil propio: leer" on public.perfiles;
create policy "perfil propio: leer" on public.perfiles for select using (id = auth.uid() and not bloqueado);

-- Ni el nutriólogo puede quitarse el bloqueo ni cambiarse cédula o carrera desde el navegador: solo el servidor (supernutriólogo).
create or replace function public.proteger_cedula() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    new.cedula := old.cedula;
    new.carrera := old.carrera;
    new.bloqueado := old.bloqueado;
    new.bloqueado_en := old.bloqueado_en;
    new.motivo_bloqueo := old.motivo_bloqueo;
  end if;
  return new;
end $$;

-- Políticas "restrictivas": se suman a las que ya existen. Una cuenta bloqueada no lee ni escribe pacientes, citas, dietas ni medidas.
do $$
declare t text;
begin
  foreach t in array array['clientes', 'citas', 'dietas', 'medidas'] loop
    execute format('drop policy if exists "bloqueados: sin acceso" on public.%I', t);
    execute format('create policy "bloqueados: sin acceso" on public.%I as restrictive for all to authenticated using ((select not public.cuenta_bloqueada())) with check ((select not public.cuenta_bloqueada()))', t);
  end loop;
end $$;

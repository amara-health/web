-- Cédula profesional y carrera del nutriólogo: se capturan al registrarlo y salen en la firma del PDF de la dieta.
-- Se puede ejecutar más de una vez sin error.

alter table public.perfiles add column if not exists cedula text;
alter table public.perfiles add column if not exists carrera text;
alter table public.perfiles drop constraint if exists perfiles_cedula_formato;
alter table public.perfiles add constraint perfiles_cedula_formato check (cedula is null or cedula ~ '^[0-9]{7,8}$');
alter table public.perfiles drop constraint if exists perfiles_carrera_largo;
alter table public.perfiles add constraint perfiles_carrera_largo check (carrera is null or char_length(carrera) between 3 and 120);

-- Al crear la cuenta del nutriólogo se guardan junto con el resto de sus datos.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, rol, nombre, apellido, celular, correo, escuela, cedula, carrera)
  values (
    new.id,
    case when new.raw_user_meta_data->>'rol' = 'cliente' then 'cliente' else 'nutriologo' end,
    new.raw_user_meta_data->>'nombre',
    new.raw_user_meta_data->>'apellido',
    new.raw_user_meta_data->>'celular',
    new.email,
    nullif(new.raw_user_meta_data->>'escuela', ''),
    nullif(new.raw_user_meta_data->>'cedula', ''),
    nullif(new.raw_user_meta_data->>'carrera', '')
  );
  return new;
end $$;

-- La firma del PDF debe ser confiable: el nutriólogo NO puede cambiar su propia cédula ni carrera desde el navegador.
-- Solo el supernutriólogo, desde el servidor (sin sesión de usuario en la base de datos).
create or replace function public.proteger_cedula() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    new.cedula := old.cedula;
    new.carrera := old.carrera;
  end if;
  return new;
end $$;
drop trigger if exists proteger_cedula on public.perfiles;
create trigger proteger_cedula before update on public.perfiles
for each row execute function public.proteger_cedula();

-- Datos de la firma: el nutriólogo ve los suyos; el paciente ve los de SU nutriólogo (sin acceso al resto de su perfil).
create or replace function public.firma_nutriologo() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nombre', nullif(trim(concat_ws(' ', p.nombre, p.apellido)), ''),
    'cedula', p.cedula,
    'carrera', p.carrera,
    'escuela', p.escuela
  )
  from public.perfiles p
  where p.id = coalesce(
    (select id from public.perfiles where id = auth.uid() and rol = 'nutriologo'),
    (select nutriologo_id from public.clientes where user_id = auth.uid() limit 1)
  );
$$;
revoke all on function public.firma_nutriologo() from public, anon;
grant execute on function public.firma_nutriologo() to authenticated;

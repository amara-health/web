-- Escuela de estudios del nutriólogo + hasta 5 PDF (cédula u otros documentos de su perfil profesional).

alter table public.perfiles add column if not exists escuela text;

-- El trigger de alta ahora también guarda la escuela que viene en los datos del usuario.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, rol, nombre, apellido, celular, correo, escuela)
  values (
    new.id,
    case when new.raw_user_meta_data->>'rol' = 'cliente' then 'cliente' else 'nutriologo' end,
    new.raw_user_meta_data->>'nombre',
    new.raw_user_meta_data->>'apellido',
    new.raw_user_meta_data->>'celular',
    new.email,
    nullif(new.raw_user_meta_data->>'escuela', '')
  );
  return new;
end $$;

-- Documentos: la tabla y el bucket son PRIVADOS y sin políticas; solo el servidor (llave de servicio) los usa,
-- después de comprobar que quien pide es el propio nutriólogo (subir, ver, borrar) o el supernutriólogo (ver).
create table if not exists public.nutriologo_documentos (
  id uuid primary key default gen_random_uuid(),
  nutriologo_id uuid not null references public.perfiles(id) on delete cascade,
  nombre text not null,
  archivo text not null,
  tamano integer not null,
  created_at timestamptz not null default now()
);
create index if not exists nutriologo_documentos_nutriologo_idx on public.nutriologo_documentos (nutriologo_id);
alter table public.nutriologo_documentos enable row level security;

-- Tope de 5 documentos por nutriólogo, también a nivel de base de datos.
create or replace function public.limitar_documentos_nutriologo() returns trigger
language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.nutriologo_id::text));
  if (select count(*) from public.nutriologo_documentos where nutriologo_id = new.nutriologo_id) >= 5 then
    raise exception 'Máximo 5 documentos por nutriólogo' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists limitar_documentos on public.nutriologo_documentos;
create trigger limitar_documentos before insert on public.nutriologo_documentos
for each row execute function public.limitar_documentos_nutriologo();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos-nutriologo', 'documentos-nutriologo', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

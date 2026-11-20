-- Amara: prepara la tabla "clientes" para guardar los datos personales del paciente CIFRADOS (AES-256-GCM, hecho por el servidor).
-- Esta migración no cifra nada por sí sola: solo ajusta columnas, índices y la vista. El cifrado de los pacientes que ya existen
-- lo hace scripts/cifrar-pacientes.mjs. Mientras tanto la app lee los datos viejos (sin cifrar) sin problema.
-- Se puede correr varias veces.

-- La vista toma una copia de las columnas, y fecha_nacimiento cambia de tipo: primero se quita.
drop view if exists public.clientes_v;

-- La fecha cifrada es texto, no "date". Los valores existentes se conservan como 'AAAA-MM-DD'.
do $$ begin
  if (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'clientes' and column_name = 'fecha_nacimiento') = 'date' then
    alter table public.clientes alter column fecha_nacimiento type text using fecha_nacimiento::text;
  end if;
end $$;

-- Huella (HMAC) del correo: detecta pacientes repetidos sin guardar el correo en claro.
alter table public.clientes add column if not exists correo_hash text;

-- Los índices únicos sobre el correo ya no sirven (el correo cifrado es distinto cada vez); se sustituyen por la huella.
drop index if exists public.clientes_correo_unico;
drop index if exists public.clientes_correo_por_nutriologo;
create unique index if not exists clientes_correo_hash_unico on public.clientes (correo_hash) where correo_hash is not null;

-- La edad ya no se puede calcular en la base (la fecha va cifrada): la calcula el servidor. La vista queda solo por compatibilidad.
drop function if exists public.edad_de(date);
create view public.clientes_v with (security_invoker = true) as
  select c.* from public.clientes c;

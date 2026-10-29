-- Amara: un cliente pertenece a un solo nutriólogo. Ejecutar después de 002_ajustes.sql.
-- Deshace la regla "correo único por nutriólogo" de la 002 y vuelve a hacer único el correo y la cuenta.
drop index if exists public.clientes_correo_por_nutriologo;
drop index if exists public.clientes_user_id_idx;
create unique index clientes_correo_unico on public.clientes (lower(correo));
alter table public.clientes add constraint clientes_user_id_key unique (user_id);

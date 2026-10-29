-- Amara: ajustes sobre 001_esquema_inicial.sql

-- ───────────── Contraseña temporal: pasa de clientes a perfiles ─────────────
-- Una misma persona puede ser cliente de varios nutriólogos, pero tiene una sola cuenta de acceso.
-- Por eso el indicador pertenece a la cuenta (perfiles) y no a cada ficha de cliente.
alter table public.clientes drop column debe_cambiar_contrasena;
alter table public.perfiles
  add column debe_cambiar_contrasena boolean not null default false,
  add column contrasena_temporal_vence timestamptz;

-- Nadie puede cambiar esos indicadores desde el navegador: solo el servidor (llave de servicio).
-- Desde la sesión de la persona solo se pueden editar sus datos de contacto.
revoke update on public.perfiles from authenticated;
grant update (nombre, apellido, celular) on public.perfiles to authenticated;

-- ───────────── Misma persona con varios nutriólogos ─────────────
alter table public.clientes drop constraint if exists clientes_correo_key;
alter table public.clientes drop constraint if exists clientes_user_id_key;
create unique index clientes_correo_por_nutriologo on public.clientes (nutriologo_id, lower(correo));
create index clientes_user_id_idx on public.clientes (user_id);

-- ───────────── Edad calculada, no guardada ─────────────
alter table public.clientes drop column edad;

create function public.edad_de(f date) returns integer
language sql stable as $$ select date_part('year', age(current_date, f))::integer $$;

-- Para leer clientes con la edad ya calculada. Respeta las políticas RLS de quien consulta.
-- Si agregas columnas a clientes más adelante, vuelve a crear esta vista.
create view public.clientes_v with (security_invoker = true) as
  select c.*, public.edad_de(c.fecha_nacimiento) as edad from public.clientes c;

-- ───────────── Estado de las citas ─────────────
alter table public.citas
  add column estado text not null default 'programada'
  check (estado in ('programada', 'cancelada', 'realizada'));

-- ───────────── Dietas: estado actual/anterior y nombre del nutriólogo ─────────────
alter table public.dietas
  add column estado text not null default 'anterior' check (estado in ('actual', 'anterior')),
  add column nutriologo_nombre text;

update public.dietas set estado = 'actual' where activa;
update public.dietas d
   set nutriologo_nombre = coalesce(nullif(trim(concat_ws(' ', p.nombre, p.apellido)), ''), 'Nutriólogo')
  from public.perfiles p where p.id = d.nutriologo_id;

drop index if exists public.dietas_una_activa;
alter table public.dietas drop column activa;
alter table public.dietas alter column nutriologo_nombre set not null;
create unique index dietas_una_actual on public.dietas (cliente_id) where estado = 'actual';

-- Asigna una dieta en un solo paso: la actual pasa a "anterior" y la nueva queda "actual".
-- Si no había dieta actual, simplemente se guarda como actual. Todo ocurre en una transacción.
create function public.asignar_dieta(p_cliente_id uuid, p_nombre text, p_contenido jsonb)
returns uuid
language plpgsql set search_path = public as $$
declare
  v_id uuid;
  v_nutriologo text;
begin
  if not public.es_mi_cliente(p_cliente_id) then
    raise exception 'Cliente no encontrado' using errcode = '42501';
  end if;

  select coalesce(nullif(trim(concat_ws(' ', nombre, apellido)), ''), 'Nutriólogo')
    into v_nutriologo from public.perfiles where id = auth.uid();

  update public.dietas set estado = 'anterior'
   where cliente_id = p_cliente_id and estado = 'actual';

  insert into public.dietas (cliente_id, nutriologo_id, nutriologo_nombre, nombre, contenido, estado)
  values (p_cliente_id, auth.uid(), v_nutriologo, p_nombre, p_contenido, 'actual')
  returning id into v_id;

  return v_id;
end $$;

revoke all on function public.asignar_dieta(uuid, text, jsonb) from public, anon;
grant execute on function public.asignar_dieta(uuid, text, jsonb) to authenticated;

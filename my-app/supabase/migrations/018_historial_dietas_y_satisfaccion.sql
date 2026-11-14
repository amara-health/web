-- Historial de dietas y satisfacción de las citas.
-- 1) Cada dieta guarda cuándo estuvo vigente, sus calorías, objetivo, actividad, macros y alcance (tiempos y colaciones), y la cita en la que se asignó.
-- 2) El historial no se puede borrar ni reescribir: una dieta solo cambia de "actual" a "anterior".
-- 3) El paciente califica (1 a 5) una cita concluida, una sola vez; el nutriólogo la ve pero no la puede crear ni cambiar.
-- Se puede ejecutar más de una vez sin error.

-- ───────────── Dietas ─────────────
alter table public.dietas
  add column if not exists kcal integer,
  add column if not exists objetivo text,
  add column if not exists actividad text,
  add column if not exists macros jsonb,
  add column if not exists alcance jsonb,
  add column if not exists cita_id uuid references public.citas(id) on delete set null,
  add column if not exists reemplazada_en timestamptz;

-- Dietas anteriores: se rellenan con lo que ya traía su contenido.
update public.dietas
   set kcal = round((contenido->'meta'->>'kcal')::numeric)::int
 where kcal is null and (contenido->'meta'->>'kcal') ~ '^[0-9]+(\.[0-9]+)?$';
update public.dietas set macros = contenido->'meta'->'macros' where macros is null and contenido->'meta'->'macros' is not null;
update public.dietas set alcance = contenido->'alcance' where alcance is null and contenido->'alcance' is not null;

-- Cuándo dejó de ser la vigente: el momento en que se asignó la siguiente dieta del mismo paciente.
update public.dietas d
   set reemplazada_en = s.siguiente
  from (select id, lead(asignada_en) over (partition by cliente_id order by asignada_en) as siguiente from public.dietas) s
 where d.id = s.id and d.estado = 'anterior' and d.reemplazada_en is null and s.siguiente is not null;

-- Asignar: la actual pasa a "anterior" (con su fecha de cierre) y la nueva queda "actual", todo en una transacción.
drop function if exists public.asignar_dieta(uuid, text, jsonb);
create or replace function public.asignar_dieta(p_cliente_id uuid, p_nombre text, p_contenido jsonb, p_cita_id uuid default null)
returns uuid
language plpgsql set search_path = public as $$
declare
  v_id uuid;
  v_nutriologo text;
  v_cita uuid;
begin
  if not public.es_mi_cliente(p_cliente_id) then
    raise exception 'Cliente no encontrado' using errcode = '42501';
  end if;

  select coalesce(nullif(trim(concat_ws(' ', nombre, apellido)), ''), 'Nutriólogo')
    into v_nutriologo from public.perfiles where id = auth.uid();

  -- Solo se enlaza la cita si de verdad es de este paciente y de este nutriólogo.
  select id into v_cita from public.citas where id = p_cita_id and cliente_id = p_cliente_id and nutriologo_id = auth.uid();

  update public.dietas set estado = 'anterior', reemplazada_en = now()
   where cliente_id = p_cliente_id and estado = 'actual';

  insert into public.dietas (cliente_id, nutriologo_id, nutriologo_nombre, nombre, contenido, estado, kcal, objetivo, actividad, macros, alcance, cita_id)
  values (
    p_cliente_id, auth.uid(), v_nutriologo, p_nombre, p_contenido, 'actual',
    case when (p_contenido->'meta'->>'kcal') ~ '^[0-9]+(\.[0-9]+)?$' then round((p_contenido->'meta'->>'kcal')::numeric)::int end,
    nullif(left(p_contenido->>'objetivo', 40), ''),
    nullif(left(p_contenido->>'actividad', 40), ''),
    p_contenido->'meta'->'macros',
    p_contenido->'alcance',
    v_cita
  )
  returning id into v_id;

  return v_id;
end $$;
revoke all on function public.asignar_dieta(uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.asignar_dieta(uuid, text, jsonb, uuid) to authenticated;

-- Historial inmutable: el nutriólogo puede leer, agregar y cerrar dietas (pasarlas a "anterior"), pero no borrarlas ni reescribirlas.
drop policy if exists "nutriologo: dietas de sus clientes" on public.dietas;
create policy "nutriologo: leer dietas de sus clientes" on public.dietas for select
  using (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id));
create policy "nutriologo: asignar dietas" on public.dietas for insert
  with check (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id));
create policy "nutriologo: cerrar dietas" on public.dietas for update
  using (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id))
  with check (nutriologo_id = auth.uid() and public.es_mi_cliente(cliente_id));

create or replace function public.proteger_historial_dietas() returns trigger
language plpgsql as $$
begin
  -- De una dieta ya guardada solo pueden cambiar su estado y su fecha de cierre.
  new.cliente_id := old.cliente_id;
  new.nutriologo_id := old.nutriologo_id;
  new.nutriologo_nombre := old.nutriologo_nombre;
  new.nombre := old.nombre;
  new.contenido := old.contenido;
  new.asignada_en := old.asignada_en;
  new.kcal := old.kcal;
  new.objetivo := old.objetivo;
  new.actividad := old.actividad;
  new.macros := old.macros;
  new.alcance := old.alcance;
  new.cita_id := old.cita_id;
  return new;
end $$;
drop trigger if exists proteger_historial_dietas on public.dietas;
create trigger proteger_historial_dietas before update on public.dietas
for each row execute function public.proteger_historial_dietas();

-- ───────────── Satisfacción de la cita ─────────────
alter table public.citas
  add column if not exists satisfaccion smallint check (satisfaccion between 1 and 5),
  add column if not exists satisfaccion_comentario text check (char_length(satisfaccion_comentario) <= 500),
  add column if not exists calificada_en timestamptz;

-- La calificación solo puede escribirla la función calificar_cita (la usa el paciente). Cualquier otro intento se ignora.
create or replace function public.proteger_calificacion() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('amara.calificando', true), '') = 'si' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.satisfaccion := null; new.satisfaccion_comentario := null; new.calificada_en := null;
  else
    new.satisfaccion := old.satisfaccion; new.satisfaccion_comentario := old.satisfaccion_comentario; new.calificada_en := old.calificada_en;
  end if;
  return new;
end $$;
drop trigger if exists proteger_calificacion on public.citas;
create trigger proteger_calificacion before insert or update on public.citas
for each row execute function public.proteger_calificacion();

-- El paciente califica una cita suya ya concluida, una sola vez.
create or replace function public.calificar_cita(p_cita_id uuid, p_estrellas integer, p_comentario text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.citas%rowtype;
begin
  if p_estrellas is null or p_estrellas < 1 or p_estrellas > 5 then
    raise exception 'La calificación debe ser de 1 a 5' using errcode = '22023';
  end if;
  select * into c from public.citas where id = p_cita_id;
  if not found or not public.soy_el_cliente(c.cliente_id) then
    raise exception 'Cita no encontrada' using errcode = '42501';
  end if;
  if c.estado <> 'concluida' then
    raise exception 'Solo se pueden calificar citas concluidas' using errcode = '22023';
  end if;
  if c.satisfaccion is not null then
    raise exception 'Esta cita ya fue calificada' using errcode = '22023';
  end if;
  perform set_config('amara.calificando', 'si', true);
  update public.citas
     set satisfaccion = p_estrellas,
         satisfaccion_comentario = nullif(left(trim(coalesce(p_comentario, '')), 500), ''),
         calificada_en = now()
   where id = p_cita_id;
end $$;
revoke all on function public.calificar_cita(uuid, integer, text) from public, anon;
grant execute on function public.calificar_cita(uuid, integer, text) to authenticated;

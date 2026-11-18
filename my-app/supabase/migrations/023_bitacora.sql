-- Bitácora de acciones: el supernutriólogo ve qué cambió cada usuario, acción por acción.
-- La llenan triggers de la base de datos, así que registra todo lo que ocurra en las tablas sin importar de dónde venga la petición.
-- Privacidad: NO guarda datos clínicos ni de contacto de pacientes (ni nombres, ni valores de medidas o de la dieta); solo qué se hizo,
-- quién lo hizo, cuándo y los nombres de los campos que cambiaron. Al paciente se le identifica con un código corto, no con su nombre.
-- Es de solo agregar: nadie puede editar ni borrar registros. Se puede ejecutar más de una vez sin error.

create table if not exists public.bitacora (
  id bigint generated always as identity primary key,
  creado_en timestamptz not null default now(),
  actor_id uuid,                 -- quién hizo la acción (null = sistema)
  actor_rol text,                -- 'supernutriologo' | 'nutriologo' | 'cliente' | 'sistema'
  actor_nombre text,             -- solo de personal (nutriólogos y supernutriólogo); nunca de pacientes
  nutriologo_id uuid,            -- nutriólogo al que corresponde la acción (sin llave foránea: el registro sobrevive si se borra la cuenta)
  nutriologo_nombre text,
  cliente_codigo text,           -- 6 primeros caracteres del id del paciente
  entidad text not null,         -- 'cita' | 'dieta' | 'paciente' | 'medidas' | 'nutriologo' | 'documento'
  entidad_id uuid,
  accion text not null,          -- texto legible en español
  detalle jsonb not null default '{}'::jsonb
);
create index if not exists bitacora_creado_idx on public.bitacora (creado_en desc, id desc);
create index if not exists bitacora_nutriologo_idx on public.bitacora (nutriologo_id, creado_en desc);
create index if not exists bitacora_entidad_idx on public.bitacora (entidad, creado_en desc);

alter table public.bitacora enable row level security;
-- Solo el supernutriólogo puede leerla desde el navegador; nadie puede escribir desde el navegador (solo los triggers y el servidor).
drop policy if exists "bitacora: super lee" on public.bitacora;
create policy "bitacora: super lee" on public.bitacora for select
  using (exists (select 1 from public.perfiles p where p.id = auth.uid() and p.rol = 'supernutriologo'));

-- Solo agregar: se bloquea editar y borrar.
create or replace function public.bitacora_solo_agregar() returns trigger
language plpgsql as $$
begin
  raise exception 'La bitácora no se puede modificar ni borrar' using errcode = 'insufficient_privilege';
end $$;
drop trigger if exists bitacora_inmutable on public.bitacora;
create trigger bitacora_inmutable before update or delete on public.bitacora
for each row execute function public.bitacora_solo_agregar();

-- Nombre de una persona del personal (nutriólogo o supernutriólogo).
create or replace function public.nombre_personal(uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select nullif(trim(concat_ws(' ', nombre, apellido)), '') from public.perfiles where id = uid and rol in ('nutriologo', 'supernutriologo');
$$;

-- Escribe un renglón. Lo usan los triggers y (con la llave de servicio) las rutas del servidor.
create or replace function public.escribir_bitacora(
  p_actor uuid, p_nutriologo uuid, p_cliente uuid, p_entidad text, p_entidad_id uuid, p_accion text, p_detalle jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare v_rol text;
begin
  select rol into v_rol from public.perfiles where id = p_actor;
  insert into public.bitacora (actor_id, actor_rol, actor_nombre, nutriologo_id, nutriologo_nombre, cliente_codigo, entidad, entidad_id, accion, detalle)
  values (
    p_actor, coalesce(v_rol, 'sistema'),
    case when v_rol in ('nutriologo', 'supernutriologo') then public.nombre_personal(p_actor) end,
    p_nutriologo, public.nombre_personal(p_nutriologo),
    case when p_cliente is null then null else left(p_cliente::text, 6) end,
    p_entidad, p_entidad_id, p_accion, coalesce(p_detalle, '{}'::jsonb)
  );
end $$;
revoke all on function public.escribir_bitacora(uuid, uuid, uuid, text, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.nombre_personal(uuid) from public, anon, authenticated;

-- Nombres de las columnas que cambiaron (sin sus valores), ignorando las que cambian solas.
create or replace function public.columnas_cambiadas(v_old jsonb, v_new jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(n.key order by n.key), '{}')
  from jsonb_each(v_new) n
  where n.value is distinct from v_old -> n.key and n.key not in ('created_at', 'edad');
$$;

create or replace function public.registrar_bitacora() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_fila jsonb := coalesce(v_new, v_old);
  v_uid uuid := auth.uid();
  v_actor uuid;
  v_nutri uuid;
  v_cliente uuid;
  v_ent text;
  v_id uuid := (v_fila ->> 'id')::uuid;
  v_accion text;
  v_det jsonb := '{}'::jsonb;
  v_cols text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    v_cols := public.columnas_cambiadas(v_old, v_new);
    if coalesce(array_length(v_cols, 1), 0) = 0 then return new; end if;
  end if;

  -- A qué nutriólogo y paciente corresponde la fila.
  if tg_table_name = 'clientes' then
    v_ent := 'paciente'; v_nutri := (v_fila ->> 'nutriologo_id')::uuid; v_cliente := v_id;
  elsif tg_table_name in ('citas', 'dietas') then
    v_ent := case tg_table_name when 'citas' then 'cita' else 'dieta' end;
    v_nutri := (v_fila ->> 'nutriologo_id')::uuid; v_cliente := (v_fila ->> 'cliente_id')::uuid;
  elsif tg_table_name = 'medidas' then
    v_ent := 'medidas'; v_cliente := (v_fila ->> 'cliente_id')::uuid;
    select nutriologo_id into v_nutri from public.clientes where id = v_cliente;
  elsif tg_table_name = 'nutriologo_documentos' then
    v_ent := 'documento'; v_nutri := (v_fila ->> 'nutriologo_id')::uuid;
  elsif tg_table_name = 'perfiles' then
    v_ent := 'nutriologo'; v_nutri := v_id;
  end if;

  -- Borrados en cascada (al borrar al paciente se borran sus citas, dietas y medidas): ya queda el renglón del paciente.
  if tg_op = 'DELETE' and tg_table_name in ('citas', 'dietas', 'medidas') and not exists (select 1 from public.clientes where id = v_cliente) then
    return old;
  end if;

  -- Quién lo hizo: la sesión; si la llamada vino del servidor (llave de servicio), el nutriólogo dueño del registro.
  v_actor := coalesce(v_uid, v_nutri);

  if tg_table_name = 'clientes' then
    if tg_op = 'INSERT' then v_accion := 'Registró un paciente nuevo';
    elsif tg_op = 'DELETE' then v_accion := 'Eliminó un paciente';
    else
      -- Campos de acceso o de control interno que cambian solos no son una edición del paciente.
      v_cols := array_remove(array_remove(array_remove(v_cols, 'user_id'), 'estatus'), 'debe_cambiar_contrasena');
      if coalesce(array_length(v_cols, 1), 0) = 0 then return new; end if;
      v_accion := 'Editó la ficha de un paciente'; v_det := jsonb_build_object('campos', v_cols);
    end if;

  elsif tg_table_name = 'citas' then
    if tg_op = 'INSERT' then v_accion := 'Agendó una cita'; v_det := jsonb_build_object('fecha_hora', v_new ->> 'fecha_hora');
    elsif tg_op = 'DELETE' then v_accion := 'Eliminó una cita'; v_det := jsonb_build_object('fecha_hora', v_old ->> 'fecha_hora', 'estado', v_old ->> 'estado');
    elsif v_old ->> 'estado' is distinct from v_new ->> 'estado' then
      v_det := jsonb_build_object('de', v_old ->> 'estado', 'a', v_new ->> 'estado');
      if v_new ->> 'estado' = 'cancelada' then
        v_accion := 'Canceló una cita'; v_det := v_det || jsonb_build_object('motivo', v_new ->> 'motivo_cancelacion');
      elsif v_new ->> 'estado' = 'en_proceso' then v_accion := 'Inició una cita';
      elsif v_new ->> 'estado' = 'concluida' then v_accion := 'Finalizó una cita';
      else v_accion := 'Cambió el estado de una cita';
      end if;
      -- Si en el mismo guardado también se registró el pago, queda como acción aparte.
      if v_old ->> 'pago_estado' is distinct from v_new ->> 'pago_estado' then
        perform public.escribir_bitacora(coalesce(v_uid, v_nutri), v_nutri, v_cliente, 'cita', v_id, 'Registró el pago de una cita',
          jsonb_build_object('metodo', v_new ->> 'pago_metodo', 'monto', v_new ->> 'monto'));
      end if;
    elsif v_old ->> 'pago_estado' is distinct from v_new ->> 'pago_estado' then
      v_accion := 'Registró el pago de una cita';
      v_det := jsonb_build_object('metodo', v_new ->> 'pago_metodo', 'monto', v_new ->> 'monto');
    elsif v_old ->> 'fecha_hora' is distinct from v_new ->> 'fecha_hora' then
      v_accion := 'Reprogramó una cita'; v_det := jsonb_build_object('de', v_old ->> 'fecha_hora', 'a', v_new ->> 'fecha_hora');
    elsif v_old ->> 'satisfaccion' is distinct from v_new ->> 'satisfaccion' then
      v_accion := 'El paciente calificó su cita'; v_det := jsonb_build_object('estrellas', v_new ->> 'satisfaccion');
      v_actor := coalesce(v_uid, (select user_id from public.clientes where id = v_cliente));
    else v_accion := 'Editó una cita'; v_det := jsonb_build_object('campos', v_cols);
    end if;

  elsif tg_table_name = 'dietas' then
    if tg_op = 'INSERT' then v_accion := 'Asignó una dieta'; v_det := jsonb_build_object('kcal', v_new ->> 'kcal');
    elsif tg_op = 'DELETE' then v_accion := 'Eliminó una dieta';
    elsif v_old ->> 'satisfaccion' is distinct from v_new ->> 'satisfaccion' then
      v_accion := 'El paciente calificó su dieta'; v_det := jsonb_build_object('estrellas', v_new ->> 'satisfaccion');
      v_actor := coalesce(v_uid, (select user_id from public.clientes where id = v_cliente));
    elsif v_old ->> 'contenido' is distinct from v_new ->> 'contenido' then v_accion := 'Editó el contenido de una dieta';
    elsif v_old ->> 'activa' is distinct from v_new ->> 'activa' or v_old ->> 'estado' is distinct from v_new ->> 'estado' then
      v_accion := case when (v_new ->> 'activa')::boolean then 'Activó una dieta' else 'Reemplazó una dieta por otra nueva' end;
    else v_accion := 'Editó una dieta'; v_det := jsonb_build_object('campos', v_cols);
    end if;

  elsif tg_table_name = 'medidas' then
    v_det := jsonb_build_object('tipo', v_fila ->> 'tipo');
    v_accion := case tg_op when 'INSERT' then 'Guardó medidas de un paciente' when 'DELETE' then 'Eliminó medidas de un paciente' else 'Editó medidas de un paciente' end;
    if tg_op = 'UPDATE' then v_det := v_det || jsonb_build_object('campos', v_cols); end if;

  elsif tg_table_name = 'nutriologo_documentos' then
    v_accion := case tg_op when 'INSERT' then 'Subió un documento' else 'Eliminó un documento' end;
    v_det := jsonb_build_object('nombre', v_fila ->> 'nombre');

  elsif tg_table_name = 'perfiles' then
    -- Solo cambios que hace la propia persona con su sesión. Lo que hace el supernutriólogo lo registra el servidor.
    if v_uid is null or tg_op <> 'UPDATE' or v_fila ->> 'rol' <> 'nutriologo' then return coalesce(new, old); end if;
    v_cols := array_remove(v_cols, 'rol');
    if coalesce(array_length(v_cols, 1), 0) = 0 then return new; end if;
    v_accion := 'Editó su perfil'; v_det := jsonb_build_object('campos', v_cols);
  end if;

  perform public.escribir_bitacora(v_actor, v_nutri, v_cliente, v_ent, v_id, v_accion, v_det);
  return coalesce(new, old);
exception when others then
  -- La bitácora nunca debe impedir que el nutriólogo trabaje.
  raise warning 'bitácora: %', sqlerrm;
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['clientes', 'citas', 'dietas', 'medidas', 'nutriologo_documentos', 'perfiles'] loop
    execute format('drop trigger if exists bitacora_%1$s on public.%1$I', t);
    execute format('create trigger bitacora_%1$s after insert or update or delete on public.%1$I for each row execute function public.registrar_bitacora()', t);
  end loop;
end $$;

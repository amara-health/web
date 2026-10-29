-- Amara: el nutriólogo puede consultar si su cliente ya creó su propia contraseña
-- (sin poder leer el perfil completo del cliente).
create function public.estado_acceso_cliente(p_cliente_id uuid)
returns table (debe_cambiar boolean, vence timestamptz)
language sql stable security definer set search_path = public as $$
  select p.debe_cambiar_contrasena, p.contrasena_temporal_vence
  from public.clientes c
  join public.perfiles p on p.id = c.user_id
  where c.id = p_cliente_id
    and c.nutriologo_id = auth.uid();
$$;

revoke all on function public.estado_acceso_cliente(uuid) from public, anon;
grant execute on function public.estado_acceso_cliente(uuid) to authenticated;

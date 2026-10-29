-- Amara: el cliente puede leer el nombre de su nutriólogo sin ver el resto de su perfil.
create function public.mi_nutriologo() returns text
language sql stable security definer set search_path = public as $$
  select nullif(trim(concat_ws(' ', p.nombre, p.apellido)), '')
  from public.clientes c
  join public.perfiles p on p.id = c.nutriologo_id
  where c.user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.mi_nutriologo() from public, anon;
grant execute on function public.mi_nutriologo() to authenticated;

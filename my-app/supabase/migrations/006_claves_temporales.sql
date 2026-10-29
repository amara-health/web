-- Amara: contraseñas temporales guardadas CIFRADAS (el cifrado se hace en el servidor con una llave
-- que no está en la base de datos). Solo existen mientras el cliente es nuevo y no crea la suya.
create table public.claves_temporales (
  cliente_id uuid primary key references public.clientes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  cifrada text not null,
  creada_en timestamptz not null default now()
);

-- Sin políticas y sin permisos: ninguna sesión del navegador (nutriólogo o cliente) puede leerla ni escribirla.
-- Solo el servidor, con la llave de servicio.
alter table public.claves_temporales enable row level security;
revoke all on public.claves_temporales from anon, authenticated;

-- Al guardar los datos de inicio (el cliente deja de ser "nuevo") se borra su contraseña temporal guardada.
create or replace function public.marcar_cliente() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo = 'inicio' then
    update public.clientes set estatus = 'cliente' where id = new.cliente_id;
    delete from public.claves_temporales where cliente_id = new.cliente_id;
  end if;
  return new;
end $$;

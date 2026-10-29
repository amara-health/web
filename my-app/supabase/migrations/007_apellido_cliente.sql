-- Amara: apellido del cliente.
-- Los clientes que ya existían quedan con apellido vacío; el nutriólogo puede completarlo desde su ficha.
alter table public.clientes add column apellido text not null default '';

-- La vista toma una copia de las columnas al crearse, por eso se vuelve a crear.
drop view if exists public.clientes_v;
create view public.clientes_v with (security_invoker = true) as
  select c.*, public.edad_de(c.fecha_nacimiento) as edad from public.clientes c;

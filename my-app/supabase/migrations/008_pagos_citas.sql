-- Amara: pago de cada cita, registrado por el nutriólogo (sin reembolsos ni cancelaciones de pago).
-- El monto lo captura el nutriólogo cada vez. Los permisos ya los cubren las políticas existentes de "citas".
alter table public.citas
  add column monto numeric(10, 2) check (monto > 0),
  add column pago_estado text not null default 'pendiente' check (pago_estado in ('pendiente', 'pagado')),
  add column pago_metodo text check (pago_metodo in ('efectivo', 'transferencia', 'tarjeta')),
  add column pagada_en timestamptz,
  add constraint citas_pago_completo check (pago_estado = 'pendiente' or (monto is not null and pago_metodo is not null));

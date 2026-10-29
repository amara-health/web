-- Amara: link de cobro propio de cada nutriólogo (Stripe, Mercado Pago, su banco...).
-- Lo edita desde su perfil; las políticas de "perfiles" ya permiten que cada quien actualice el suyo.
alter table public.perfiles
  add column link_cobro text check (link_cobro is null or (link_cobro ~* '^https://' and length(link_cobro) <= 500));

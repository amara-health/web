-- Amara: cada cita dura 1 hora y un nutriólogo no puede tener dos citas que se traslapen.
-- Las citas canceladas no ocupan horario. Una cita que termina a las 11:00 no choca con otra que empieza a las 11:00.

-- ANTES de ejecutar: revisa que no existan citas que ya se traslapen (si salen filas, corrígelas o cancélalas primero).
--   select a.id, b.id, a.fecha_hora, b.fecha_hora
--   from public.citas a join public.citas b
--     on a.nutriologo_id = b.nutriologo_id and a.id < b.id
--    and a.estado <> 'cancelada' and b.estado <> 'cancelada'
--    and a.fecha_hora < b.fecha_hora + interval '1 hour' and b.fecha_hora < a.fecha_hora + interval '1 hour';

create extension if not exists btree_gist;

-- Se usa la hora en UTC (sin zona) para que la expresión sea inmutable, como exigen los índices.
alter table public.citas
  add constraint citas_sin_traslape
  exclude using gist (
    nutriologo_id with =,
    tsrange((fecha_hora at time zone 'UTC'), (fecha_hora at time zone 'UTC') + interval '1 hour') with &&
  ) where (estado <> 'cancelada');

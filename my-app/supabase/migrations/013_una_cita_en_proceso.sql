-- Un nutriólogo no puede tener dos citas "en proceso" al mismo tiempo.
-- Si ya hubiera varias (por pruebas), se deja en proceso la más reciente y las demás vuelven a "programada".
update public.citas c
   set estado = 'programada'
 where estado = 'en_proceso'
   and exists (
     select 1 from public.citas o
      where o.nutriologo_id = c.nutriologo_id and o.estado = 'en_proceso'
        and (o.fecha_hora > c.fecha_hora or (o.fecha_hora = c.fecha_hora and o.id > c.id))
   );

create unique index if not exists citas_una_en_proceso
  on public.citas (nutriologo_id)
  where estado = 'en_proceso';

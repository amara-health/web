-- Datos de inicio: la complexión deja de ser un número (ahora es chica, mediana o grande) y se quita C. abdomen.
-- Ojo: los valores numéricos de complexión que ya estuvieran guardados se pierden (no tienen equivalente en las 3 opciones).
alter table public.medidas alter column complexion type text using null;
alter table public.medidas drop constraint if exists medidas_complexion_check;
alter table public.medidas add constraint medidas_complexion_check check (complexion is null or complexion in ('chica', 'mediana', 'grande'));
alter table public.medidas drop column if exists c_abdomen;

-- Historia clínica: se quita "Macronutrimentos y porcentaje de adecuación" y "Hábitos alimenticios" pasa a llamarse
-- "Percepción de hábitos alimenticios" (los datos ya capturados se conservan bajo el nombre nuevo).
update public.clientes
   set historia = (historia - 'habitos_alimenticios' - 'macronutrimentos_y_porcentaje_de_adecuacion')
                  || case when historia ? 'habitos_alimenticios'
                          then jsonb_build_object('percepcion_de_habitos_alimenticios', historia -> 'habitos_alimenticios')
                          else '{}'::jsonb end
 where historia ?| array['habitos_alimenticios', 'macronutrimentos_y_porcentaje_de_adecuacion'];

-- Amara: se eliminó del formulario la sección "Diagnóstico e intervención nutricia".
-- Esto borra esos campos de la historia de los clientes que ya existían (es opcional: la app ya no los muestra).
update public.clientes
   set historia = historia - array['diagnostico_nutricio_lista_de_problemas', 'indicacion', 'metas_establecidas', 'temas_de_educacion', 'otras_estrategias']
 where historia ?| array['diagnostico_nutricio_lista_de_problemas', 'indicacion', 'metas_establecidas', 'temas_de_educacion', 'otras_estrategias'];

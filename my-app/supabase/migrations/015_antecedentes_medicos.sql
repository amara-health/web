-- Renombra las claves de historia para los campos "Antecedentes médicos ..."
update clientes
set historia = (historia - 'antecedentes_personales' - 'antecedentes_familiares_padres_hermanos_abuelos')
  || case when historia ? 'antecedentes_personales'
       then jsonb_build_object('antecedentes_medicos_personales', historia->'antecedentes_personales') else '{}'::jsonb end
  || case when historia ? 'antecedentes_familiares_padres_hermanos_abuelos'
       then jsonb_build_object('antecedentes_medicos_familiares_padres_hermanos_abuelos', historia->'antecedentes_familiares_padres_hermanos_abuelos') else '{}'::jsonb end
where historia ? 'antecedentes_personales' or historia ? 'antecedentes_familiares_padres_hermanos_abuelos';

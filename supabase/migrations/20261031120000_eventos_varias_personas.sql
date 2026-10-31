/*
  # Eventos con varias personas

  ## Cambios
  - `eventos.quien` pasa de text a text[] (uno o varios miembros de `usuarios`)
  - Los eventos con 'Todos' se convierten en la lista de todos los miembros
  - Se quita el CHECK con nombres fijos: los miembros salen de la tabla `usuarios`
  - 'Todos' deja de ser un usuario: en la app es un atajo que selecciona a todos

  ## Atención
  La versión anterior de la app envía `quien` como texto y fallará al guardar
  eventos tras aplicar esta migración. Actualizar la app a la vez.
*/

ALTER TABLE eventos DROP CONSTRAINT IF EXISTS eventos_quien_check;

ALTER TABLE eventos ADD COLUMN personas text[];

UPDATE eventos SET personas = CASE
  WHEN quien = 'Todos' THEN COALESCE(
    (SELECT array_agg(nombre ORDER BY orden) FROM usuarios WHERE nombre <> 'Todos'),
    ARRAY[quien]
  )
  ELSE ARRAY[quien]
END;

ALTER TABLE eventos DROP COLUMN quien;
ALTER TABLE eventos RENAME COLUMN personas TO quien;
ALTER TABLE eventos ALTER COLUMN quien SET NOT NULL;
ALTER TABLE eventos ADD CONSTRAINT eventos_quien_check CHECK (cardinality(quien) > 0);

DELETE FROM usuarios WHERE nombre = 'Todos';

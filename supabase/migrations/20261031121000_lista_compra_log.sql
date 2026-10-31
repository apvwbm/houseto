/*
  # Historial de la lista de la compra

  ## Descripción
  Registra cuándo se añade, borra, marca o desmarca cada item de `lista_compra`.
  No hay usuarios, así que solo se guarda qué y cuándo, no quién.

  ## Funcionamiento
  - Un trigger en `lista_compra` escribe en `lista_compra_log`
  - Las reordenaciones (cambios de `orden`) no se registran
  - Cada escritura borra las entradas de más de 8 días: no hace falta pg_cron
  - La app solo puede leer el log (sin políticas de escritura para anon):
    el trigger escribe con SECURITY DEFINER
*/

CREATE TABLE IF NOT EXISTS lista_compra_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_nombre text NOT NULL,
  accion text NOT NULL CHECK (accion IN ('añadido', 'borrado', 'marcado', 'desmarcado')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lista_compra_log_created_at ON lista_compra_log (created_at);

ALTER TABLE lista_compra_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Acceso anon select lista_compra_log"
  ON lista_compra_log FOR SELECT
  TO anon
  USING (true);

CREATE OR REPLACE FUNCTION registrar_cambio_lista_compra()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nombre text;
  v_accion text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_nombre := NEW.nombre;
    v_accion := 'añadido';
  ELSIF TG_OP = 'DELETE' THEN
    v_nombre := OLD.nombre;
    v_accion := 'borrado';
  ELSIF NEW.comprado IS DISTINCT FROM OLD.comprado THEN
    v_nombre := NEW.nombre;
    v_accion := CASE WHEN NEW.comprado THEN 'marcado' ELSE 'desmarcado' END;
  ELSE
    RETURN NULL;
  END IF;

  INSERT INTO lista_compra_log (item_nombre, accion) VALUES (v_nombre, v_accion);

  -- Solo se guardan los últimos 8 días
  DELETE FROM lista_compra_log WHERE created_at < now() - interval '8 days';

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_lista_compra_log ON lista_compra;

CREATE TRIGGER trg_lista_compra_log
  AFTER INSERT OR UPDATE OR DELETE ON lista_compra
  FOR EACH ROW EXECUTE FUNCTION registrar_cambio_lista_compra();

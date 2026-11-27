-- Ejecutar TODO este bloque en SQL Editor del proyecto kajrhgmhcmwzexwoecwz.
-- Clientes correctos: DULCAFE, LIRIS, KAWKA, PEPE PEZ, PEZ AZUL.
-- Solo corrige precios de FANNY CARPIO. Incluye todos sus períodos.
-- Consolida únicamente duplicados con importes y estado idénticos.
DO $correccion$
DECLARE fanny uuid;
BEGIN
  LOCK TABLE public.vendedores, public.clientes, public.lista_precios_clientes IN SHARE ROW EXCLUSIVE MODE;
  SELECT id INTO STRICT fanny FROM public.vendedores WHERE nombre = 'FANNY CARPIO';

  CREATE TEMP TABLE mapa_clientes_fanny (anterior text PRIMARY KEY, correcto text NOT NULL) ON COMMIT DROP;
  INSERT INTO mapa_clientes_fanny VALUES
    ('DULCAFE','DULCAFE'), ('LIRIS','LIRIS'), ('KAWKA','KAWKA'),
    ('PEPE PEZ','PEPE PEZ'), ('PEZ AZUL','PEZ AZUL'),
    ('JOPACA','PEPE PEZ'), ('ALIPAESGROUP','PEPE PEZ'),
    ('VANESSA SAONA','PEZ AZUL'), ('AZULPEZV','PEZ AZUL'),
    ('CORPORACION PEZ AZUL','PEZ AZUL'), ('DELISAB','PEZ AZUL'),
    ('JUAN CARLOS ALCIVAR MENDOZA','PEZ AZUL'), ('BLUEFISHFOOD','PEZ AZUL');

  IF EXISTS (
    SELECT 1 FROM public.clientes c
    JOIN (SELECT DISTINCT correcto FROM mapa_clientes_fanny) m ON m.correcto=c.nombre
    WHERE c.vendedor_id IS DISTINCT FROM fanny
  ) THEN
    RAISE EXCEPTION 'Uno de los clientes destino pertenece a otro vendedor. No se cambió ningún dato.';
  END IF;

  INSERT INTO public.clientes(nombre,vendedor_id,activo)
  SELECT DISTINCT correcto,fanny,true FROM mapa_clientes_fanny
  ON CONFLICT(nombre) DO UPDATE SET activo=true;

  CREATE TEMP TABLE precios_fanny_corregidos ON COMMIT DROP AS
  SELECT l.*, destino.id AS destino_id,
    row_number() OVER (
      PARTITION BY destino.id,l.producto_id,l.periodo
      ORDER BY (l.cliente_id=destino.id) DESC,l.updated_at DESC,l.id
    ) AS posicion
  FROM public.lista_precios_clientes l
  JOIN public.clientes origen ON origen.id=l.cliente_id
  JOIN mapa_clientes_fanny m ON m.anterior=origen.nombre
  JOIN public.clientes destino ON destino.nombre=m.correcto
  WHERE l.vendedor_id=fanny;

  IF EXISTS (
    SELECT 1 FROM precios_fanny_corregidos
    GROUP BY destino_id,producto_id,periodo
    HAVING count(DISTINCT jsonb_build_array(pvp_sin_iva,pvp_con_iva,descuento_pct,costo_sin_iva,costo_con_iva,activo))>1
  ) THEN
    RAISE EXCEPTION 'Hay precios distintos para un mismo producto y cliente destino. Se cancela todo para revisarlos.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM precios_fanny_corregidos t
    JOIN public.lista_precios_clientes l
      ON l.cliente_id=t.destino_id AND l.producto_id=t.producto_id AND l.periodo=t.periodo
    WHERE l.vendedor_id<>fanny
  ) THEN
    RAISE EXCEPTION 'Existe un precio destino de otro vendedor. Se cancela toda la corrección.';
  END IF;

  -- Se conserva un registro por producto/período, con exactamente los mismos valores.
  DELETE FROM public.lista_precios_clientes l
  USING precios_fanny_corregidos t WHERE l.id=t.id AND t.posicion>1;

  UPDATE public.lista_precios_clientes l SET cliente_id=t.destino_id,updated_at=now()
  FROM precios_fanny_corregidos t
  WHERE l.id=t.id AND t.posicion=1 AND l.cliente_id<>t.destino_id;

  -- Conserva las razones sociales en el catálogo, inactivas solo si ya no tienen precios.
  UPDATE public.clientes c SET activo=false
  FROM mapa_clientes_fanny m
  WHERE c.nombre=m.anterior AND m.anterior<>m.correcto AND c.vendedor_id=fanny
    AND NOT EXISTS (SELECT 1 FROM public.lista_precios_clientes l WHERE l.cliente_id=c.id);
END;
$correccion$;

SELECT c.nombre AS cliente,l.periodo,count(*) AS registros
FROM public.lista_precios_clientes l
JOIN public.clientes c ON c.id=l.cliente_id
JOIN public.vendedores v ON v.id=l.vendedor_id
WHERE v.nombre='FANNY CARPIO' AND l.activo
GROUP BY c.nombre,l.periodo ORDER BY c.nombre,l.periodo;

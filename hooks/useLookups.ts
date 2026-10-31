import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';

export interface Usuario {
  id: string;
  nombre: string;
  color: string;
  orden: number;
}

interface Lookups {
  categoriasRecetas: string[];
  usuarios: Usuario[];
}

// Caché a nivel de módulo: una sola petición compartida por todos los componentes
let cache: Lookups | null = null;
let peticion: Promise<Lookups | null> | null = null;

function cargarLookups() {
  peticion ??= Promise.all([
    supabase.from('categorias_recetas').select('nombre').order('orden', { ascending: true }),
    supabase.from('usuarios').select('*').order('orden', { ascending: true }),
  ]).then(([r1, r2]) => {
    if (r1.error || r2.error) {
      // Sin caché: el siguiente componente que monte lo reintenta
      peticion = null;
      return null;
    }
    cache = {
      categoriasRecetas: r1.data.map((r) => r.nombre),
      usuarios: r2.data as Usuario[],
    };
    return cache;
  });
  return peticion;
}

export function useLookups() {
  const [datos, setDatos] = useState(cache);

  useEffect(() => {
    if (datos) return;
    let montado = true;
    cargarLookups().then((d) => {
      if (montado && d) setDatos(d);
    });
    return () => {
      montado = false;
    };
  }, [datos]);

  const usuarioColors = useMemo(() => {
    const mapa: Record<string, string> = {};
    for (const u of datos?.usuarios ?? []) mapa[u.nombre] = u.color;
    return mapa;
  }, [datos]);

  return {
    categoriasRecetas: datos?.categoriasRecetas ?? [],
    usuarios: datos?.usuarios ?? [],
    usuarioColors,
  };
}

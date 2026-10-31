import { View, Text, SectionList, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { useState, useEffect, useCallback } from 'react';
import { Check, Plus, Trash2, Undo2 } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { LogCompra, MESES, DIAS_SEMANA } from '@/lib/types';
import { fechaISO } from '@/lib/utils';
import { colors, fontSize, spacing, radius } from '@/lib/theme';

// La BD purga lo anterior, pero se filtra también aquí por si no ha habido escrituras recientes
const DIAS_HISTORIAL = 8;

const ACCIONES: Record<LogCompra['accion'], { texto: string; color: string; Icono: typeof Check }> = {
  añadido: { texto: 'Añadido', color: colors.success, Icono: Plus },
  marcado: { texto: 'Marcado', color: colors.primary, Icono: Check },
  desmarcado: { texto: 'Desmarcado', color: colors.warning, Icono: Undo2 },
  borrado: { texto: 'Borrado', color: colors.error, Icono: Trash2 },
};

const dosCifras = (n: number) => String(n).padStart(2, '0');

function etiquetaDia(d: Date): string {
  const hoy = new Date();
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  if (fechaISO(d) === fechaISO(hoy)) return 'Hoy';
  if (fechaISO(d) === fechaISO(ayer)) return 'Ayer';
  return `${DIAS_SEMANA[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3).toLowerCase()}`;
}

/** Agrupa por día y hora local. Los logs llegan ordenados del más reciente al más antiguo. */
function agruparPorHora(logs: LogCompra[]) {
  const secciones: { title: string; data: LogCompra[] }[] = [];
  for (const log of logs) {
    const d = new Date(log.created_at);
    const h = d.getHours();
    const title = `${etiquetaDia(d)} · ${dosCifras(h)}:00 – ${dosCifras((h + 1) % 24)}:00`;
    const ultima = secciones[secciones.length - 1];
    if (ultima?.title === title) ultima.data.push(log);
    else secciones.push({ title, data: [log] });
  }
  return secciones;
}

export default function HistorialScreen() {
  const [logs, setLogs] = useState<LogCompra[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const fetchLogs = useCallback(() => {
    const desde = new Date(Date.now() - DIAS_HISTORIAL * 24 * 60 * 60 * 1000).toISOString();
    return supabase
      .from('lista_compra_log')
      .select('*')
      .gte('created_at', desde)
      .order('created_at', { ascending: false })
      .then(({ data, error: err }) => {
        setError(!!err);
        if (data) setLogs(data);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  async function onRefresh() {
    setRefreshing(true);
    await fetchLogs();
    setRefreshing(false);
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={styles.content}
      sections={agruparPorHora(logs)}
      keyExtractor={(log) => String(log.id)}
      stickySectionHeadersEnabled
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }
      ListHeaderComponent={
        <Text style={styles.aviso}>
          Cambios de los últimos {DIAS_HISTORIAL} días. No se guarda quién los hizo.
        </Text>
      }
      ListEmptyComponent={
        <Text style={styles.vacio}>
          {error ? 'No se pudo cargar el historial.' : 'Sin cambios en los últimos días.'}
        </Text>
      }
      renderSectionHeader={({ section }) => <Text style={styles.seccion}>{section.title}</Text>}
      renderItem={({ item }) => {
        const { texto, color, Icono } = ACCIONES[item.accion];
        const d = new Date(item.created_at);
        return (
          <View style={styles.fila}>
            <Text style={styles.hora}>
              {dosCifras(d.getHours())}:{dosCifras(d.getMinutes())}
            </Text>
            <View style={[styles.icono, { backgroundColor: color + '1A' }]}>
              <Icono size={14} color={color} strokeWidth={2.5} />
            </View>
            <Text style={styles.nombre} numberOfLines={1}>
              {item.item_nombre}
            </Text>
            <Text style={[styles.accion, { color }]}>{texto}</Text>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 100,
  },
  aviso: {
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  vacio: {
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.md,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xxxl,
  },
  seccion: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    backgroundColor: colors.background,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  hora: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  icono: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nombre: {
    flex: 1,
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.md,
    color: colors.text,
  },
  accion: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.xs,
  },
});

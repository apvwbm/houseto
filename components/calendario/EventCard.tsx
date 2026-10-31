import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Clock, Calendar, Trash2 } from 'lucide-react-native';
import { Evento } from '@/lib/types';
import { useLookups } from '@/hooks/useLookups';
import { colors, fontSize, spacing, radius } from '@/lib/theme';

interface EventCardProps {
  evento: Evento;
  onEdit: () => void;
  onDelete: () => void;
}

function formatTime(time: string | null) {
  if (!time) return null;
  return time.slice(0, 5);
}

// Aita + Ama juntos se muestran como una sola etiqueta
const AITATXOS = { nombre: 'Aitatxos', miembros: ['Aita', 'Ama'] };

function etiquetasQuien(quien: string[]): string[] {
  if (!AITATXOS.miembros.every((m) => quien.includes(m))) return quien;
  const resto = quien.filter((q) => !AITATXOS.miembros.includes(q));
  const pos = quien.findIndex((q) => AITATXOS.miembros.includes(q));
  return [...resto.slice(0, pos), AITATXOS.nombre, ...resto.slice(pos)];
}

// Color intermedio entre dos hex (#RRGGBB)
function mezclar(a: string, b: string) {
  const canal = (i: number) =>
    Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2)
      .toString(16)
      .padStart(2, '0');
  return `#${canal(1)}${canal(3)}${canal(5)}`;
}

function formatDateShort(date: string) {
  const [, m, d] = date.split('-');
  return `${parseInt(d)}/${parseInt(m)}`;
}

export function EventCard({ evento, onEdit, onDelete }: EventCardProps) {
  const { usuarioColors } = useLookups();
  const [aita, ama] = AITATXOS.miembros.map((m) => usuarioColors[m]);
  const colorDe = (q: string) =>
    (q === AITATXOS.nombre && aita && ama ? mezclar(aita, ama) : usuarioColors[q]) ||
    colors.textSecondary;
  const etiquetas = etiquetasQuien(evento.quien);
  const accentColor = colorDe(etiquetas[0]);
  const isMultiDay = evento.fecha_inicio !== evento.fecha_fin;

  return (
    <TouchableOpacity
      style={[styles.card, { borderLeftColor: accentColor }]}
      onPress={onEdit}
      activeOpacity={0.7}
    >
      <View style={styles.content}>
        <Text style={styles.nombre}>{evento.nombre}</Text>

        <View style={styles.badgesRow}>
          {etiquetas.map((q) => {
            const c = colorDe(q);
            return (
              <View key={q} style={[styles.quienBadge, { backgroundColor: c + '20' }]}>
                <Text style={[styles.quienText, { color: c }]}>{q}</Text>
              </View>
            );
          })}
        </View>

        {evento.descripcion ? (
          <Text style={styles.descripcion} numberOfLines={2}>
            {evento.descripcion}
          </Text>
        ) : null}

        {isMultiDay && (
          <View style={styles.timeRow}>
            <Calendar size={13} color={colors.textMuted} strokeWidth={2} />
            <Text style={styles.timeText}>
              {formatDateShort(evento.fecha_inicio)} — {formatDateShort(evento.fecha_fin)}
            </Text>
          </View>
        )}

        <View style={styles.timeRow}>
          <Clock size={13} color={colors.textMuted} strokeWidth={2} />
          <Text style={styles.timeText}>
            {evento.hora_inicio
              ? `${formatTime(evento.hora_inicio)}${evento.hora_fin ? ` - ${formatTime(evento.hora_fin)}` : ''}`
              : 'Todo el día'}
          </Text>
        </View>
      </View>

      <TouchableOpacity onPress={onDelete} style={styles.actionBtn} activeOpacity={0.7}>
        <Trash2 size={16} color={colors.error} strokeWidth={2} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  nombre: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.md,
    color: colors.text,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  quienBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  quienText: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.xs,
  },
  descripcion: {
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  timeText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  actionBtn: {
    padding: spacing.sm,
    marginLeft: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
});

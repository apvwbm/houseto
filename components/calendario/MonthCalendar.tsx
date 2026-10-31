import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Evento, MESES, DIAS_SEMANA_CORTO } from '@/lib/types';
import { fechaISO } from '@/lib/utils';
import { useLookups } from '@/hooks/useLookups';
import { colors, fontSize, spacing } from '@/lib/theme';

interface MonthCalendarProps {
  year: number;
  month: number;
  eventos: Evento[];
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

export function MonthCalendar({
  year,
  month,
  eventos,
  selectedDate,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}: MonthCalendarProps) {
  const { usuarios, usuarioColors } = useLookups();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();

  let startWeekday = firstDay.getDay();
  startWeekday = startWeekday === 0 ? 6 : startWeekday - 1;

  function formatDate(day: number) {
    return fechaISO(new Date(year, month, day));
  }

  // Personas con algo ese día (un punto por persona, no por evento)
  const personasPorDia: Record<string, Set<string>> = {};
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = formatDate(d);
    for (const ev of eventos) {
      if (dateStr < ev.fecha_inicio || dateStr > ev.fecha_fin) continue;
      personasPorDia[dateStr] ??= new Set();
      ev.quien.forEach((q) => personasPorDia[dateStr].add(q));
    }
  }
  // Orden estable de los puntos: el de la tabla usuarios
  const ordenUsuarios = usuarios.map((u) => u.nombre);

  const cells: (number | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const todayStr = fechaISO(new Date());

  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7));
  }
  while (rows[rows.length - 1]?.length < 7) {
    rows[rows.length - 1].push(null);
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onPrevMonth} style={styles.navBtn} activeOpacity={0.7}>
          <ChevronLeft size={22} color={colors.text} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.monthTitle}>
          {MESES[month]} {year}
        </Text>
        <TouchableOpacity onPress={onNextMonth} style={styles.navBtn} activeOpacity={0.7}>
          <ChevronRight size={22} color={colors.text} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      <View style={styles.weekDaysRow}>
        {DIAS_SEMANA_CORTO.map((d) => (
          <Text key={d} style={styles.weekDay}>
            {d}
          </Text>
        ))}
      </View>

      {rows.map((row, ri) => (
        <View key={ri} style={styles.weekRow}>
          {row.map((day, di) => {
            if (!day) return <View key={di} style={styles.dayCell} />;
            const dateStr = formatDate(day);
            const isToday = dateStr === todayStr;
            const isSelected = dateStr === selectedDate;
            const personas = personasPorDia[dateStr];
            const dots = personas
              ? [...personas].sort((a, b) => ordenUsuarios.indexOf(a) - ordenUsuarios.indexOf(b))
              : [];

            return (
              <TouchableOpacity
                key={di}
                style={[
                  styles.dayCell,
                  isToday && styles.todayCell,
                  isSelected && styles.selectedCell,
                ]}
                onPress={() => onSelectDate(dateStr)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    isToday && styles.todayText,
                    isSelected && styles.selectedText,
                  ]}
                >
                  {day}
                </Text>
                {dots.length > 0 && (
                  <View style={styles.dotRow}>
                    {dots.slice(0, 4).map((q) => (
                      <View
                        key={q}
                        style={[
                          styles.dot,
                          isSelected && styles.dotSelected,
                          { backgroundColor: usuarioColors[q] || colors.textSecondary },
                        ]}
                      />
                    ))}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  navBtn: {
    padding: spacing.sm,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  monthTitle: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: fontSize.lg,
    color: colors.text,
  },
  weekDaysRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekDay: {
    flex: 1,
    textAlign: 'center',
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.xs,
    color: colors.textMuted,
    paddingVertical: 4,
  },
  weekRow: {
    flexDirection: 'row',
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    minHeight: 40,
    borderRadius: 8,
  },
  todayCell: {
    backgroundColor: colors.primaryLight,
  },
  selectedCell: {
    backgroundColor: colors.primary,
  },
  dayNumber: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.sm,
    color: colors.text,
  },
  todayText: {
    color: colors.primary,
    fontFamily: 'Nunito-Bold',
  },
  selectedText: {
    color: '#fff',
    fontFamily: 'Nunito-Bold',
  },
  dotRow: {
    flexDirection: 'row',
    marginTop: 2,
    gap: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  // Sobre el fondo granate del día seleccionado los puntos necesitan borde
  dotSelected: {
    borderWidth: 1,
    borderColor: '#fff',
  },
});

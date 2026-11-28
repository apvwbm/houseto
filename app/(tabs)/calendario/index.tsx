import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { Evento, MESES, DIAS_SEMANA } from '@/lib/types';
import { fechaISO } from '@/lib/utils';
import { colors, fontSize, spacing } from '@/lib/theme';
import { MonthCalendar } from '@/components/calendario/MonthCalendar';
import { EventCard } from '@/components/calendario/EventCard';
import { EventModal } from '@/components/calendario/EventModal';

export default function CalendarioScreen() {
  const today = new Date();
  const todayStr = fechaISO(today);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingEvento, setEditingEvento] = useState<Evento | null>(null);

  // Mes de la última petición: al pasar meses rápido, una respuesta lenta no pisa a la nueva
  const mesPedidoRef = useRef('');

  const fetchEventos = useCallback(() => {
    const mes = `${year}-${month}`;
    mesPedidoRef.current = mes;
    const firstDay = fechaISO(new Date(year, month, 1));
    const lastDay = fechaISO(new Date(year, month + 1, 0));

    // Primero los de todo el día, luego por hora
    return supabase
      .from('eventos')
      .select('*')
      .lte('fecha_inicio', lastDay)
      .gte('fecha_fin', firstDay)
      .order('hora_inicio', { ascending: true, nullsFirst: true })
      .then(({ data, error }) => {
        if (mesPedidoRef.current !== mes) return;
        if (!error && data) setEventos(data);
        setLoading(false);
      });
  }, [year, month]);

  useEffect(() => {
    fetchEventos();
  }, [fetchEventos]);

  useEffect(() => {
    const channel = supabase
      .channel('eventos_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'eventos' }, () => {
        fetchEventos();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchEventos]);

  // Al cambiar de mes se selecciona hoy (si es el mes actual) o el día 1
  function irAMes(y: number, m: number) {
    const d = new Date(y, m, 1);
    if (d.getFullYear() !== year || d.getMonth() !== month) setLoading(true);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    const esMesActual = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
    setSelectedDate(esMesActual ? todayStr : fechaISO(d));
  }

  const prevMonth = () => irAMes(year, month - 1);
  const nextMonth = () => irAMes(year, month + 1);
  const irAHoy = () => irAMes(today.getFullYear(), today.getMonth());

  const selectedEvents = eventos.filter(
    (e) => selectedDate >= e.fecha_inicio && selectedDate <= e.fecha_fin
  );

  // Lanzan si Supabase falla, para que el modal muestre el error y no se cierre
  async function handleSave(data: Omit<Evento, 'id' | 'created_at' | 'updated_at'>) {
    const { error } = editingEvento
      ? await supabase
          .from('eventos')
          .update({ ...data, updated_at: new Date().toISOString() })
          .eq('id', editingEvento.id)
      : await supabase.from('eventos').insert(data);
    if (error) throw error;
    await fetchEventos();
  }

  async function handleDelete() {
    if (!editingEvento) return;
    const { error } = await supabase.from('eventos').delete().eq('id', editingEvento.id);
    if (error) throw error;
    await fetchEventos();
  }

  function openNew() {
    setEditingEvento(null);
    setModalVisible(true);
  }

  function openEdit(ev: Evento) {
    setEditingEvento(ev);
    setModalVisible(true);
  }

  function handleDeleteCard(ev: Evento) {
    Alert.alert('Borrar evento', `¿Borrar "${ev.nombre}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('eventos').delete().eq('id', ev.id);
          if (error) Alert.alert('Error', 'No se pudo borrar el evento.');
          await fetchEventos();
        },
      },
    ]);
  }

  function formatSelectedDate() {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dia = DIAS_SEMANA[new Date(y, m - 1, d).getDay()];
    const prefijo = selectedDate === todayStr ? 'Hoy, ' : '';
    return `${prefijo}${dia} ${d} de ${MESES[m - 1].toLowerCase()}`;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Calendario</Text>
        <View style={styles.topBarActions}>
          {selectedDate !== todayStr && (
            <TouchableOpacity style={styles.hoyBtn} onPress={irAHoy} activeOpacity={0.8}>
              <Text style={styles.hoyBtnText}>Hoy</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.addBtn} onPress={openNew} activeOpacity={0.8}>
            <Plus size={22} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <MonthCalendar
          year={year}
          month={month}
          eventos={eventos}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onPrevMonth={prevMonth}
          onNextMonth={nextMonth}
        />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{formatSelectedDate()}</Text>

          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
          ) : selectedEvents.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>Sin eventos para este día</Text>
              <TouchableOpacity onPress={openNew} activeOpacity={0.8}>
                <Text style={styles.emptyLink}>+ Añadir evento</Text>
              </TouchableOpacity>
            </View>
          ) : (
            selectedEvents.map((ev) => (
              <EventCard
                key={ev.id}
                evento={ev}
                onEdit={() => openEdit(ev)}
                onDelete={() => handleDeleteCard(ev)}
              />
            ))
          )}
        </View>
      </ScrollView>

      <EventModal
        visible={modalVisible}
        evento={editingEvento}
        defaultDate={selectedDate}
        onClose={() => setModalVisible(false)}
        onSave={handleSave}
        onDelete={editingEvento ? handleDelete : undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  hoyBtn: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  hoyBtnText: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.sm,
    color: colors.primary,
  },
  title: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: fontSize.xxl,
    color: colors.text,
  },
  addBtn: {
    backgroundColor: colors.primary,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  section: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.sm,
  },
  emptyText: {
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.md,
    color: colors.textMuted,
  },
  emptyLink: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.md,
    color: colors.primary,
  },
});

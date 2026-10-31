import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { useState } from 'react';
import { Calendar, Clock, Check } from 'lucide-react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Evento, MESES } from '@/lib/types';
import { fechaISO } from '@/lib/utils';
import { useLookups } from '@/hooks/useLookups';
import { colors, fontSize, spacing, radius } from '@/lib/theme';
import { Button } from '@/components/ui/Button';
import { HojaModal } from '@/components/ui/HojaModal';

interface EventModalProps {
  visible: boolean;
  evento: Evento | null;
  defaultDate: string;
  onClose: () => void;
  onSave: (data: Omit<Evento, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  onDelete?: () => Promise<void>;
}

const emptyForm = {
  nombre: '',
  descripcion: '',
  fecha_inicio: '',
  fecha_fin: '',
  hora_inicio: '',
  hora_fin: '',
  quien: [] as string[],
};

type PickerTarget = 'fecha_inicio' | 'fecha_fin' | 'hora_inicio' | 'hora_fin';

function parseDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function parseTimeStr(s: string): Date {
  const [h, min] = s.split(':').map(Number);
  const d = new Date();
  d.setHours(h, min, 0, 0);
  return d;
}

function formatTimeStr(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatDateDisplay(s: string): string {
  if (!s) return 'Seleccionar';
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MESES[m - 1]?.slice(0, 3)} ${y}`;
}

export function EventModal({
  visible,
  evento,
  defaultDate,
  onClose,
  onSave,
  onDelete,
}: EventModalProps) {
  const { usuarios, usuarioColors } = useLookups();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);

  // Al abrirse se rellena el formulario (ajuste de estado en render, sin efecto)
  const [visibleAntes, setVisibleAntes] = useState(false);
  if (visible !== visibleAntes) {
    setVisibleAntes(visible);
    if (visible) {
      setForm(
        evento
          ? {
              nombre: evento.nombre,
              descripcion: evento.descripcion || '',
              fecha_inicio: evento.fecha_inicio,
              fecha_fin: evento.fecha_fin,
              hora_inicio: evento.hora_inicio?.slice(0, 5) || '',
              hora_fin: evento.hora_fin?.slice(0, 5) || '',
              quien: evento.quien,
            }
          : { ...emptyForm, fecha_inicio: defaultDate, fecha_fin: defaultDate }
      );
      setError('');
      setPickerTarget(null);
    }
  }

  const todosSeleccionados =
    usuarios.length > 0 && usuarios.every((u) => form.quien.includes(u.nombre));

  function togglePersona(nombre: string) {
    setForm((f) => ({
      ...f,
      quien: f.quien.includes(nombre)
        ? f.quien.filter((q) => q !== nombre)
        : // Mantener el orden de la tabla usuarios
          usuarios.map((u) => u.nombre).filter((n) => n === nombre || f.quien.includes(n)),
    }));
  }

  function toggleTodos() {
    setForm((f) => ({ ...f, quien: todosSeleccionados ? [] : usuarios.map((u) => u.nombre) }));
  }

  function getPickerValue(): Date {
    const valor = pickerTarget ? form[pickerTarget] : '';
    if (!valor) return new Date();
    return pickerTarget === 'fecha_inicio' || pickerTarget === 'fecha_fin'
      ? parseDateStr(valor)
      : parseTimeStr(valor);
  }

  function handlePickerChange(event: DateTimePickerEvent, selectedDate?: Date) {
    const target = pickerTarget;
    setPickerTarget(null);
    if (event.type === 'dismissed' || !selectedDate || !target) return;

    if (target === 'fecha_inicio') {
      const dateStr = fechaISO(selectedDate);
      setForm((f) => ({
        ...f,
        fecha_inicio: dateStr,
        fecha_fin: !f.fecha_fin || f.fecha_fin < dateStr ? dateStr : f.fecha_fin,
      }));
    } else if (target === 'fecha_fin') {
      setForm((f) => ({ ...f, fecha_fin: fechaISO(selectedDate) }));
    } else {
      setForm((f) => ({ ...f, [target]: formatTimeStr(selectedDate) }));
    }
  }

  async function handleSave() {
    setError('');
    if (!form.nombre.trim()) return setError('El nombre es obligatorio');
    if (!form.fecha_inicio || !form.fecha_fin) return setError('Las fechas son obligatorias');
    if (form.fecha_fin < form.fecha_inicio) {
      return setError('La fecha fin no puede ser anterior a la fecha inicio');
    }
    if (
      form.fecha_inicio === form.fecha_fin &&
      form.hora_inicio &&
      form.hora_fin &&
      form.hora_fin < form.hora_inicio
    ) {
      return setError('La hora fin no puede ser anterior a la hora inicio');
    }
    if (form.quien.length === 0) return setError('Elige al menos una persona');

    setSaving(true);
    try {
      await onSave({
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim(),
        fecha_inicio: form.fecha_inicio,
        fecha_fin: form.fecha_fin,
        hora_inicio: form.hora_inicio || null,
        hora_fin: form.hora_fin || null,
        quien: form.quien,
      });
      onClose();
    } catch {
      setError('Error al guardar. Comprueba la conexión.');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!onDelete) return;
    Alert.alert('Borrar evento', '¿Seguro que quieres borrar este evento?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await onDelete();
            onClose();
          } catch {
            setError('Error al borrar.');
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  }

  const isDatePicker = pickerTarget === 'fecha_inicio' || pickerTarget === 'fecha_fin';

  function campoPicker(target: PickerTarget, label: string) {
    const valor = form[target];
    const esFecha = target === 'fecha_inicio' || target === 'fecha_fin';
    const Icono = esFecha ? Calendar : Clock;
    return (
      <View style={[styles.formGroup, { flex: 1 }]}>
        <Text style={styles.label}>{label}</Text>
        <TouchableOpacity
          style={styles.pickerField}
          onPress={() => setPickerTarget(target)}
          activeOpacity={0.7}
        >
          <Icono size={16} color={colors.textSecondary} strokeWidth={2} />
          <Text style={[styles.pickerFieldText, !valor && { color: colors.textMuted }]}>
            {esFecha ? formatDateDisplay(valor) : valor || 'Sin hora'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <HojaModal
      visible={visible}
      titulo={evento ? 'Editar evento' : 'Nuevo evento'}
      onClose={onClose}
      pie={
        <>
          {evento && onDelete ? (
            <Button
              title="Borrar"
              onPress={handleDelete}
              variant="danger"
              loading={deleting}
              style={{ flex: 1 }}
            />
          ) : (
            <Button title="Cancelar" onPress={onClose} variant="ghost" style={{ flex: 1 }} />
          )}
          <Button
            title={evento ? 'Guardar' : 'Crear'}
            onPress={handleSave}
            loading={saving}
            style={{ flex: 1 }}
          />
        </>
      }
    >
      <View style={styles.formGroup}>
        <Text style={styles.label}>Nombre *</Text>
        <TextInput
          style={styles.input}
          value={form.nombre}
          onChangeText={(v) => setForm((f) => ({ ...f, nombre: v }))}
          placeholder="Nombre del evento"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="sentences"
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Quién *</Text>
        <View style={styles.quienRow}>
          {usuarios.length > 1 && (
            <TouchableOpacity
              style={[
                styles.quienBtn,
                todosSeleccionados && { backgroundColor: colors.text, borderColor: colors.text },
              ]}
              onPress={toggleTodos}
              activeOpacity={0.8}
            >
              <Text
                style={[styles.quienBtnText, { color: todosSeleccionados ? '#fff' : colors.text }]}
              >
                Todos
              </Text>
            </TouchableOpacity>
          )}
          {usuarios.map(({ nombre }) => {
            const selected = form.quien.includes(nombre);
            const ac = usuarioColors[nombre] || colors.textSecondary;
            return (
              <TouchableOpacity
                key={nombre}
                style={[styles.quienBtn, selected && { backgroundColor: ac, borderColor: ac }]}
                onPress={() => togglePersona(nombre)}
                activeOpacity={0.8}
              >
                {selected && <Check size={14} color="#fff" strokeWidth={3} />}
                <Text style={[styles.quienBtnText, { color: selected ? '#fff' : ac }]}>
                  {nombre}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.row}>
        {campoPicker('fecha_inicio', 'Fecha inicio *')}
        {campoPicker('fecha_fin', 'Fecha fin *')}
      </View>

      <View style={styles.row}>
        {campoPicker('hora_inicio', 'Hora inicio')}
        {campoPicker('hora_fin', 'Hora fin')}
      </View>

      {(form.hora_inicio || form.hora_fin) && (
        <TouchableOpacity
          style={styles.clearTimeBtn}
          onPress={() => setForm((f) => ({ ...f, hora_inicio: '', hora_fin: '' }))}
          activeOpacity={0.7}
        >
          <Text style={styles.clearTimeText}>Quitar horas (todo el día)</Text>
        </TouchableOpacity>
      )}

      <View style={styles.formGroup}>
        <Text style={styles.label}>Descripción</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={form.descripcion}
          onChangeText={(v) => setForm((f) => ({ ...f, descripcion: v }))}
          placeholder="Descripción (opcional)"
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
        />
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {pickerTarget && (
        <DateTimePicker
          value={getPickerValue()}
          mode={isDatePicker ? 'date' : 'time'}
          is24Hour={true}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handlePickerChange}
        />
      )}
    </HojaModal>
  );
}

const styles = StyleSheet.create({
  formGroup: {
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.md,
    color: colors.text,
  },
  textArea: {
    minHeight: 80,
    maxHeight: 160,
    paddingTop: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pickerField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  pickerFieldText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.md,
    color: colors.text,
  },
  clearTimeBtn: {
    alignSelf: 'flex-start',
    marginBottom: spacing.lg,
    marginTop: -spacing.sm,
  },
  clearTimeText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.xs,
    color: colors.error,
  },
  quienRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  quienBtn: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: 4,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  quienBtnText: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.sm,
  },
  errorText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.sm,
    color: colors.error,
    marginBottom: spacing.md,
  },
});

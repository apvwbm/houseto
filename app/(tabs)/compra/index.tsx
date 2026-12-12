import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  FlatList,
  RefreshControl,
  Animated,
  Alert,
} from 'react-native';
import React, { useState, useEffect, useCallback, useRef, useMemo, memo } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Plus, Check, X, GripVertical, Pencil, ArrowDownAZ, Search, ListOrdered, RotateCcw, History } from 'lucide-react-native';
import DragList, { DragListRenderItemInfo } from 'react-native-draglist';
import { supabase } from '@/lib/supabase';
import { ItemCompra } from '@/lib/types';
import { normalizar } from '@/lib/utils';
import { colors, fontSize, spacing, radius } from '@/lib/theme';
import { Button } from '@/components/ui/Button';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { HojaModal } from '@/components/ui/HojaModal';


/* ─────────────────────────────────────
   Helper: buscar items comprados por texto (query a Supabase)
   ───────────────────────────────────── */
async function searchCheckedItems(query: string): Promise<ItemCompra[]> {
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await supabase
    .from('lista_compra')
    .select('*')
    .eq('comprado', true)
    .ilike('nombre', `%${q}%`)
    .order('updated_at', { ascending: false });
  if (error || !data) return [];
  // Sin borrar, un producto comprado varias veces deja filas repetidas: se muestra solo la última
  const porNombre = new Map<string, ItemCompra>();
  for (const item of data) {
    if (!porNombre.has(normalizar(item.nombre))) porNombre.set(normalizar(item.nombre), item);
  }
  return [...porNombre.values()];
}

interface ItemFormData {
  nombre: string;
  cantidad: string;
}

const emptyForm: ItemFormData = {
  nombre: '',
  cantidad: '',
};

/* ─────────────────────────────────────
   Helper: ordenar items por orden ascendente.
   Los huecos en `orden` (tras marcar) no importan: solo cuenta el orden relativo,
   así no hay que reescribir toda la lista en la BD cada vez.
   ───────────────────────────────────── */
function sortByOrden(arr: ItemCompra[]): ItemCompra[] {
  return [...arr].sort((a, b) => a.orden - b.orden);
}

function siguienteOrden(arr: ItemCompra[]): number {
  return arr.length > 0 ? Math.max(...arr.map((i) => i.orden)) + 1 : 0;
}

/* Separator data item used in the flat list */
const SEPARATOR_ID = '__separator__';

type ListItem =
  | (ItemCompra & { type: 'item' })
  | { type: 'separator'; id: string };

const noop = () => {};

/* ─────────────────────────────────────
   Persistir orden a DB (fire-and-forget, no bloquea UI)
   ───────────────────────────────────── */
function persistOrdenToDB(items: ItemCompra[]) {
  const now = new Date().toISOString();
  Promise.all(
    items.map((i) =>
      supabase
        .from('lista_compra')
        .update({ orden: i.orden, updated_at: now })
        .eq('id', i.id)
    )
  );
}

/* ─────────────────────────────────────
   Memoized Item Row (evita re-renders innecesarios)
   ───────────────────────────────────── */
interface CompraItemProps {
  item: ItemCompra & { type: 'item' };
  isActive: boolean;
  isFadingOut: boolean;
  dragEnabled: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onToggle: (id: string, comprado: boolean) => void;
  onEdit: (item: ItemCompra) => void;
}

const CompraItem = memo(function CompraItem({
  item,
  isActive,
  isFadingOut,
  dragEnabled,
  onDragStart,
  onDragEnd,
  onToggle,
  onEdit,
}: CompraItemProps) {
  const showChecked = item.comprado || isFadingOut;
  return (
    <View
      style={[
        styles.itemRow,
        showChecked && styles.itemRowComprado,
        isActive && styles.itemRowActive,
      ]}
    >
      {/* Drag handle */}
      {dragEnabled && (
        <TouchableOpacity
          onPressIn={onDragStart}
          onPressOut={onDragEnd}
          style={styles.dragHandle}
          activeOpacity={0.7}
        >
          <GripVertical size={18} color={colors.textMuted} strokeWidth={2} />
        </TouchableOpacity>
      )}

      {/* Checkbox + text */}
      <TouchableOpacity
        style={[styles.itemContent, !dragEnabled && { paddingLeft: spacing.md }]}
        onPress={() => onToggle(item.id, item.comprado)}
        activeOpacity={0.7}
        disabled={isFadingOut}
      >
        <View style={[styles.checkbox, showChecked && styles.checkboxChecked]}>
          {showChecked && <Check size={14} color="#fff" strokeWidth={3} />}
        </View>
        <View style={styles.itemTextWrap}>
          <Text style={[styles.itemNombre, showChecked && styles.itemNombreComprado]}>
            {item.nombre}
          </Text>
          {item.cantidad ? (
            <Text style={styles.itemCantidad}>{item.cantidad}</Text>
          ) : null}
        </View>
      </TouchableOpacity>

      {/* Edit */}
      <TouchableOpacity
        onPress={() => onEdit(item)}
        style={styles.actionBtn}
        activeOpacity={0.7}
      >
        <Pencil size={15} color={colors.textSecondary} strokeWidth={2} />
      </TouchableOpacity>
    </View>
  );
});

/* ─────────────────────────────────────
   Separator Row (estático, sin re-renders)
   ───────────────────────────────────── */
const SeparatorRow = memo(function SeparatorRow() {
  return (
    <View style={styles.separator}>
      <View style={styles.separatorLine} />
      <Text style={styles.separatorText}>Comprado</Text>
      <View style={styles.separatorLine} />
    </View>
  );
});

/* ═════════════════════════════════════
   PANTALLA PRINCIPAL
   ═════════════════════════════════════ */
export default function CompraScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // items = solo los NO comprados
  const [items, setItems] = useState<ItemCompra[]>([]);
  // searchCheckedResults = items comprados que coinciden con la búsqueda
  const [searchCheckedResults, setSearchCheckedResults] = useState<ItemCompra[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemCompra | null>(null);
  const [form, setForm] = useState<ItemFormData>(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // Nombres añadidos desde que se abrió el formulario (alta continua)
  const [anadidos, setAnadidos] = useState<string[]>([]);
  const [ordenAlfabetico, setOrdenAlfabetico] = useState(false);
  const [busqueda, setBusqueda] = useState('');

  const nombreInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const cantidadInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Tras una acción optimista se retrasa el refetch por Realtime, para que no pise
  // el estado local antes de que la escritura llegue a la BD
  const realtimeMutedUntilRef = useRef(0);
  const muteRealtime = useCallback((ms = 2000) => {
    realtimeMutedUntilRef.current = Date.now() + ms;
  }, []);

  // Timer para debounce de búsqueda de comprados
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchItems = useCallback(
    () =>
      supabase
        .from('lista_compra')
        .select('*')
        .eq('comprado', false)
        .order('orden', { ascending: true })
        .then(({ data, error: err }) => {
          if (!err && data) setItems(sortByOrden(data));
          setLoading(false);
        }),
    []
  );

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchItems();
    // Si hay búsqueda activa, también refrescar los resultados de comprados
    if (busqueda.trim()) {
      setSearchCheckedResults(await searchCheckedItems(busqueda));
    }
    setIsRefreshing(false);
  }, [busqueda, fetchItems]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    // Debounce: una ráfaga de cambios (p. ej. reordenar) provoca un solo refetch, y los
    // cambios de otros dispositivos durante el silencio no se pierden, solo se retrasan
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel('compra_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lista_compra' }, () => {
        clearTimeout(timer);
        const espera = Math.max(0, realtimeMutedUntilRef.current - Date.now()) + 300;
        timer = setTimeout(fetchItems, espera);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [fetchItems]);

  /* ── Buscar items comprados cuando cambia la búsqueda (debounced) ── */
  // Al vaciar la búsqueda los resultados se limpian en cambiarBusqueda
  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    const q = busqueda.trim();
    if (!q) return;

    searchTimerRef.current = setTimeout(async () => {
      const results = await searchCheckedItems(q);
      setSearchCheckedResults(results);
    }, 300);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [busqueda]);

  function cambiarBusqueda(texto: string) {
    setBusqueda(texto);
    if (!texto.trim()) setSearchCheckedResults([]);
  }

  /* ── Filtrado de items no comprados por búsqueda ── */
  const itemsFiltrados = useMemo(() => {
    const q = normalizar(busqueda);
    if (!q) return items;
    return items.filter(
      (i) => normalizar(i.nombre).includes(q) || normalizar(i.cantidad || '').includes(q)
    );
  }, [items, busqueda]);

  /* ── Sorted unchecked items ── */
  const uncheckedItems = useMemo(() => {
    if (ordenAlfabetico) return [...itemsFiltrados].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return itemsFiltrados;
  }, [itemsFiltrados, ordenAlfabetico]);

  /* ── Checked items from search (excluir los que ya están en unchecked por si se desmarcó) ── */
  const checkedItems = useMemo(() => {
    if (!busqueda.trim()) return [];
    const uncheckedIds = new Set(items.map((i) => i.id));
    const filtered = searchCheckedResults.filter((i) => !uncheckedIds.has(i.id));
    if (ordenAlfabetico) return [...filtered].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return filtered;
  }, [busqueda, searchCheckedResults, items, ordenAlfabetico]);

  /* ── Build flat list data with separator ── */
  const listData: ListItem[] = useMemo(() => {
    const data: ListItem[] = [];

    for (const item of uncheckedItems) {
      data.push({ ...item, type: 'item' });
    }

    if (checkedItems.length > 0) {
      data.push({ type: 'separator', id: SEPARATOR_ID });
      for (const item of checkedItems) {
        data.push({ ...item, type: 'item' });
      }
    }

    return data;
  }, [uncheckedItems, checkedItems]);

  /* ── Form ── */
  function openForm() {
    setEditingItem(null);
    setForm(emptyForm);
    setAnadidos([]);
    setShowForm(true);
    setError('');
  }

  function openEditForm(item: ItemCompra) {
    setEditingItem(item);
    setForm({ nombre: item.nombre, cantidad: item.cantidad || '' });
    setAnadidos([]);
    setShowForm(true);
    setError('');
  }

  function closeForm() {
    setShowForm(false);
    setError('');
    setEditingItem(null);
  }

  function handleDelete() {
    const item = editingItem;
    if (!item) return;
    Alert.alert('Borrar item', `¿Borrar «${item.nombre}» de la lista?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          muteRealtime();
          const { error: err } = await supabase.from('lista_compra').delete().eq('id', item.id);
          setSaving(false);
          if (err) {
            setError('Error al borrar');
            return;
          }
          setItems((prev) => prev.filter((i) => i.id !== item.id));
          setSearchCheckedResults((prev) => prev.filter((i) => i.id !== item.id));
          closeForm();
        },
      },
    ]);
  }

  async function handleSubmit() {
    if (saving) return;
    setError('');
    const nombre = form.nombre.trim();
    const cantidad = form.cantidad.trim();
    if (!nombre) {
      setError('El nombre es obligatorio');
      return;
    }

    if (!editingItem) {
      const repetido = items.find((i) => normalizar(i.nombre) === normalizar(nombre));
      if (repetido) {
        setError(`«${repetido.nombre}» ya está en la lista`);
        return;
      }
    }

    setSaving(true);
    muteRealtime();

    if (editingItem) {
      const { error: err } = await supabase
        .from('lista_compra')
        .update({ nombre, cantidad, updated_at: new Date().toISOString() })
        .eq('id', editingItem.id);
      setSaving(false);

      if (err) {
        setError('Error al guardar');
        return;
      }

      setItems((prev) => prev.map((i) => (i.id === editingItem.id ? { ...i, nombre, cantidad } : i)));
      setSearchCheckedResults((prev) =>
        prev.map((i) => (i.id === editingItem.id ? { ...i, nombre, cantidad } : i))
      );
      closeForm();
      return;
    }

    // Nuevo item: va al final de la lista. Si ya se compró antes, se reutiliza esa fila
    // (desmarcándola) en vez de crear otra, porque los items ya no se borran
    const fila = { nombre, cantidad, comprado: false, orden: siguienteOrden(items) };
    const yaComprado = (await searchCheckedItems(nombre)).find(
      (i) => normalizar(i.nombre) === normalizar(nombre)
    );
    const { data, error: insertErr } = yaComprado
      ? await supabase
          .from('lista_compra')
          .update({ ...fila, updated_at: new Date().toISOString() })
          .eq('id', yaComprado.id)
          .select()
          .single()
      : await supabase.from('lista_compra').insert(fila).select().single();
    setSaving(false);

    if (insertErr || !data) {
      setError('Error al añadir');
      return;
    }

    // El formulario se queda abierto para añadir varios seguidos
    setItems((prev) => [...prev, data]);
    setSearchCheckedResults((prev) => prev.filter((i) => i.id !== data.id));
    setAnadidos((prev) => [...prev, nombre]);
    setForm(emptyForm);
    nombreInputRef.current?.focus();
  }

  /* ── Toggle comprado (optimista + 1 sola query a DB) ── */
  // IDs de items marcándose como comprados (para animación visual breve)
  const [fadingOutIds, setFadingOutIds] = useState<Set<string>>(new Set());
  // Timers del fade por item, para poder cancelarlos al deshacer
  const fadeTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  /* ── Snackbar de deshacer (al marcar) ── */
  const [snackbar, setSnackbar] = useState<{ texto: string; deshacer: () => void } | null>(null);
  // Timer de auto-cierre del snackbar (4 segundos)
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Valor animado para el deslizamiento del snackbar desde abajo
  const [snackbarAnim] = useState(() => new Animated.Value(0));

  // Limpiar timers al desmontar el componente
  useEffect(() => {
    const fadeTimers = fadeTimersRef.current;
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      fadeTimers.forEach(clearTimeout);
    };
  }, []);

  /* ── Mostrar snackbar con opción de deshacer ── */
  function mostrarSnackbar(texto: string, deshacer: () => void) {
    snackbarAnim.setValue(0);
    setSnackbar({ texto, deshacer });
    Animated.spring(snackbarAnim, {
      toValue: 1,
      useNativeDriver: true,
      damping: 20,
      stiffness: 300,
    }).start();
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(ocultarSnackbar, 4000);
  }

  /* ── Ocultar snackbar con animación de salida ── */
  function ocultarSnackbar() {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    Animated.timing(snackbarAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setSnackbar(null));
  }

  function pulsarDeshacer() {
    snackbar?.deshacer();
    ocultarSnackbar();
  }

  function quitarFadingOut(id: string) {
    setFadingOutIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function toggleComprado(id: string, comprado: boolean) {
    if (!comprado) {
      // Capturar el item antes de que sea eliminado (para poder revertir)
      const item = items.find((i) => i.id === id);
      if (!item) return;

      // 1. Feedback visual inmediato: mostrar check antes de quitar
      setFadingOutIds((prev) => new Set(prev).add(id));

      // 2. Tras un breve delay, quitar de la lista local
      fadeTimersRef.current.set(
        id,
        setTimeout(() => {
          fadeTimersRef.current.delete(id);
          quitarFadingOut(id);
          setItems((current) => current.filter((i) => i.id !== id));
        }, 250)
      );

      // 3. Persistir solo este item (1 query)
      muteRealtime();
      supabase
        .from('lista_compra')
        .update({ comprado: true, updated_at: new Date().toISOString() })
        .eq('id', id)
        .then(() => {});

      // 4. Snackbar para deshacer: vuelve a su posición original (conserva su `orden`)
      mostrarSnackbar(`«${item.nombre}» marcado`, () => {
        clearTimeout(fadeTimersRef.current.get(id));
        fadeTimersRef.current.delete(id);
        quitarFadingOut(id);
        setItems((current) =>
          current.some((i) => i.id === id) ? current : sortByOrden([...current, item])
        );
        muteRealtime();
        supabase
          .from('lista_compra')
          .update({ comprado: false, updated_at: new Date().toISOString() })
          .eq('id', id)
          .then(() => {});
      });
    } else {
      // Desmarcar (viene de searchCheckedResults) -> añadir al final de la lista local
      const checkedItem = searchCheckedResults.find((i) => i.id === id);
      if (!checkedItem) return;

      const newOrden = siguienteOrden(items);
      setItems((prev) => [...prev, { ...checkedItem, comprado: false, orden: newOrden }]);

      // Quitar de los resultados de búsqueda de comprados
      setSearchCheckedResults((prev) => prev.filter((i) => i.id !== id));

      // Persistir solo este item (1 query)
      muteRealtime();
      supabase
        .from('lista_compra')
        .update({ comprado: false, orden: newOrden, updated_at: new Date().toISOString() })
        .eq('id', id)
        .then(() => {});
    }
  }

  /* ── Dragging allowed only when not filtering/sorting alphabetically ── */
  const dragEnabled = !ordenAlfabetico && !busqueda.trim();

  /* ── Handle reorder from DragList (síncrono, fire-and-forget DB) ── */
  function onReordered(fromIndex: number, toIndex: number) {
    const current = [...listData];
    const [removed] = current.splice(fromIndex, 1);
    current.splice(toIndex, 0, removed);

    // Rebuild items from reordered list (skip separator, solo unchecked)
    const reordered: ItemCompra[] = [];

    for (const entry of current) {
      if (entry.type === 'separator') continue;
      if (!entry.comprado) {
        reordered.push({ ...entry, orden: reordered.length });
      }
    }

    // Actualizar UI inmediatamente
    setItems(reordered);

    // Persistir sin bloquear
    muteRealtime();
    persistOrdenToDB(reordered);
  }

  /* ── Render item para DragList ── */
  function renderDragItem(info: DragListRenderItemInfo<ListItem>) {
    const { item, onDragStart, onDragEnd, isActive } = info;

    if (item.type === 'separator') {
      return <SeparatorRow />;
    }

    return (
      <CompraItem
        item={item}
        isActive={isActive}
        isFadingOut={fadingOutIds.has(item.id)}
        dragEnabled
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onToggle={toggleComprado}
        onEdit={openEditForm}
      />
    );
  }

  /* ── Render item para FlatList (sin drag, más ligero) ── */
  function renderFlatItem({ item }: { item: ListItem }) {
    if (item.type === 'separator') {
      return <SeparatorRow />;
    }

    return (
      <CompraItem
        item={item}
        isActive={false}
        isFadingOut={fadingOutIds.has(item.id)}
        dragEnabled={false}
        onDragStart={noop}
        onDragEnd={noop}
        onToggle={toggleComprado}
        onEdit={openEditForm}
      />
    );
  }

  const keyExtractor = useCallback((item: ListItem) => item.id, []);

  // Tab bar height to account for in overlays
  const tabBarHeight = 64 + insets.bottom;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.topBar}>
        {/* Acceso discreto al historial: tocar el título */}
        <TouchableOpacity
          style={styles.titleBtn}
          onPress={() => router.push('/compra/historial')}
          activeOpacity={0.6}
        >
          <Text style={styles.title}>Compra</Text>
          <History size={14} color={colors.textMuted} strokeWidth={2} />
        </TouchableOpacity>
        <View style={styles.topBarActions}>
          <RefreshButton isRefreshing={isRefreshing} onPress={handleRefresh} />
          <TouchableOpacity
            style={[styles.sortBtn, ordenAlfabetico && styles.sortBtnActive]}
            onPress={() => setOrdenAlfabetico((v) => !v)}
            activeOpacity={0.8}
          >
            {ordenAlfabetico ? (
              <ListOrdered size={18} color={colors.primary} strokeWidth={2.5} />
            ) : (
              <ArrowDownAZ size={18} color={colors.textSecondary} strokeWidth={2} />
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBtn} onPress={openForm} activeOpacity={0.8}>
            <Plus size={22} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Buscador */}
      <View style={styles.searchContainer}>
        <Search size={16} color={colors.textMuted} strokeWidth={2} />
        <TextInput
          style={styles.searchInput}
          value={busqueda}
          onChangeText={cambiarBusqueda}
          placeholder="Buscar (también en lo ya comprado)..."
          placeholderTextColor={colors.textMuted}
        />
        {busqueda.length > 0 && (
          <TouchableOpacity onPress={() => cambiarBusqueda('')} activeOpacity={0.7}>
            <X size={16} color={colors.textMuted} strokeWidth={2} />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 40 }} />
      ) : items.length === 0 && !busqueda.trim() ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Sin items en la compra</Text>
          <TouchableOpacity onPress={openForm} activeOpacity={0.8}>
            <Text style={styles.emptyLink}>+ Añadir item</Text>
          </TouchableOpacity>
        </View>
      ) : uncheckedItems.length === 0 && checkedItems.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Sin resultados para &quot;{busqueda}&quot;</Text>
          <TouchableOpacity
            onPress={() => {
              openForm();
              setForm({ nombre: busqueda.trim(), cantidad: '' });
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.emptyLink}>+ Añadir «{busqueda.trim()}»</Text>
          </TouchableOpacity>
        </View>
      ) : dragEnabled ? (
        <DragList
          data={listData}
          renderItem={renderDragItem}
          keyExtractor={keyExtractor}
          onReordered={onReordered}
          containerStyle={styles.list}
          contentContainerStyle={[styles.listContent, { paddingBottom: 80 + tabBarHeight }]}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <FlatList
          data={listData}
          renderItem={renderFlatItem}
          keyExtractor={keyExtractor}
          style={styles.list}
          contentContainerStyle={[styles.listContent, { paddingBottom: 80 + tabBarHeight }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
        />
      )}

      <HojaModal
        visible={showForm}
        titulo={editingItem ? 'Editar item' : 'Nuevo item'}
        onClose={closeForm}
        pie={
          <>
            {editingItem ? (
              <Button title="Borrar" onPress={handleDelete} variant="danger" style={{ flex: 1 }} />
            ) : (
              <Button
                title={anadidos.length === 0 ? 'Cancelar' : 'Listo'}
                onPress={closeForm}
                variant="ghost"
                style={{ flex: 1 }}
              />
            )}
            <Button
              title={editingItem ? 'Guardar' : 'Añadir'}
              onPress={handleSubmit}
              loading={saving}
              style={{ flex: 1 }}
            />
          </>
        }
      >
        <View style={styles.formContent}>
          <View style={styles.formGroup}>
            <Text style={styles.label}>Producto *</Text>
            <TextInput
              ref={nombreInputRef}
              style={styles.input}
              value={form.nombre}
              onChangeText={(v) => setForm((f) => ({ ...f, nombre: v }))}
              placeholder="Nombre del producto"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="sentences"
              autoFocus
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => cantidadInputRef.current?.focus()}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Cantidad (opcional)</Text>
            <TextInput
              ref={cantidadInputRef}
              style={styles.input}
              value={form.cantidad}
              onChangeText={(v) => setForm((f) => ({ ...f, cantidad: v }))}
              placeholder="Ej: 2kg, 1L"
              placeholderTextColor={colors.textMuted}
              returnKeyType={editingItem ? 'done' : 'send'}
              submitBehavior="submit"
              onSubmitEditing={handleSubmit}
            />
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {anadidos.length > 0 && (
            <Text style={styles.anadidosText} numberOfLines={2}>
              ✓ Añadido: {anadidos.join(', ')}
            </Text>
          )}
        </View>
      </HojaModal>

      {/* Snackbar de deshacer (aparece al marcar un item) */}
      {snackbar && (
        <Animated.View
          style={[
            styles.snackbar,
            {
              bottom: tabBarHeight + spacing.md,
              transform: [
                {
                  translateY: snackbarAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [80, 0],
                  }),
                },
              ],
              opacity: snackbarAnim,
            },
          ]}
        >
          <Text style={styles.snackbarText} numberOfLines={1}>
            {snackbar.texto}
          </Text>
          <TouchableOpacity onPress={pulsarDeshacer} style={styles.snackbarBtn} activeOpacity={0.8}>
            <RotateCcw size={14} color="#fff" strokeWidth={2.5} />
            <Text style={styles.snackbarBtnText}>Deshacer</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

    </SafeAreaView>
  );
}

/* ─────────────────────────────────────
   Styles
   ───────────────────────────────────── */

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
  titleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sortBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sortBtnActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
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
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.sm,
    color: colors.text,
    paddingVertical: 0,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    gap: 2,
  },
  itemRowComprado: {
    opacity: 0.55,
  },
  itemRowActive: {
    backgroundColor: colors.primaryLight,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    transform: [{ scale: 1.02 }],
  },
  dragHandle: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  itemTextWrap: {
    flex: 1,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  itemNombre: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.md,
    color: colors.text,
  },
  itemNombreComprado: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  itemCantidad: {
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: 2,
  },
  actionBtn: {
    padding: spacing.sm,
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.md,
    gap: spacing.sm,
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  separatorText: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.xs,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  formContent: {
    gap: spacing.lg,
    marginBottom: spacing.sm,
  },
  formGroup: {
    gap: spacing.sm,
  },
  label: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.sm,
    color: colors.textSecondary,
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
  errorText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.sm,
    color: colors.error,
  },
  anadidosText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.sm,
    color: colors.success,
  },
  snackbar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.md,
    gap: spacing.md,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    zIndex: 100,
  },
  snackbarText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.sm,
    color: colors.text,
    flex: 1,
  },
  snackbarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  snackbarBtnText: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.sm,
    color: '#fff',
  },
});

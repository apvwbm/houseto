import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  Linking,
} from 'react-native';
import { useState, useCallback } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { supabase } from '@/lib/supabase';
import { isRemoteUrl, deleteRecetaFoto, deleteRecetaVideo } from '@/lib/storage';
import { Receta } from '@/lib/types';
import { colors, fontSize, spacing, radius } from '@/lib/theme';
import { Button } from '@/components/ui/Button';

/* ─────────────────────────────────────
   Helper: renderizar texto con links clicables
   ───────────────────────────────────── */
const URL_REGEX = /(https?:\/\/[^\s,;)>\]]+)/i;

function TextoConLinks({ texto, style }: { texto: string; style: object }) {
  // split con grupo de captura: las posiciones impares son siempre las URLs
  const parts = texto.split(URL_REGEX);

  const handleLinkPress = useCallback((url: string) => {
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'No se pudo abrir el enlace');
    });
  }, []);

  return (
    <Text style={style}>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <Text
            key={idx}
            style={{ color: colors.primary, textDecorationLine: 'underline' }}
            onPress={() => handleLinkPress(part)}
          >
            {part}
          </Text>
        ) : (
          part
        )
      )}
    </Text>
  );
}

export default function RecetaDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [receta, setReceta] = useState<Receta | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  // Al enfocar (también al volver de editar) se recarga
  useFocusEffect(
    useCallback(() => {
      supabase
        .from('recetas')
        .select('*')
        .eq('id', id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (!error) setReceta(data);
          setLoading(false);
        });
    }, [id])
  );

  async function handleDelete() {
    Alert.alert(
      'Borrar receta',
      '¿Seguro que quieres borrar esta receta?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            const { error } = await supabase.from('recetas').delete().eq('id', id);
            if (error) {
              setDeleting(false);
              Alert.alert('Error', 'No se pudo borrar la receta.');
              return;
            }
            if (receta?.foto) deleteRecetaFoto(receta.foto);
            if (receta?.video_valor) deleteRecetaVideo(receta.video_valor);
            router.back();
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={styles.safeArea}>
        <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 40 }} />
      </View>
    );
  }

  if (!receta) {
    return (
      <View style={styles.safeArea}>
        <Text style={styles.errorText}>Receta no encontrada</Text>
      </View>
    );
  }

  return (
    <View style={styles.safeArea}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          {receta.foto && (
            <Image source={{ uri: receta.foto }} style={styles.fotoImage} resizeMode="cover" />
          )}
          <Text style={styles.nombre}>{receta.nombre}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Información</Text>
          <View style={styles.infoRow}>
            <Text style={styles.label}>Personas:</Text>
            <Text style={styles.value}>{receta.numero_personas}</Text>
          </View>

          {receta.categorias.length > 0 && (
            <View style={styles.categoriesSection}>
              <Text style={styles.label}>Categorías:</Text>
              <View style={styles.categoriesRow}>
                {receta.categorias.map((cat, idx) => (
                  <View key={idx} style={styles.categoryBadge}>
                    <Text style={styles.categoryText}>{cat}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {receta.descripcion && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Descripción</Text>
            <TextoConLinks texto={receta.descripcion} style={styles.descripcion} />
          </View>
        )}

        {receta.video_valor && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Video</Text>
            {isRemoteUrl(receta.video_valor) ? (
              <TouchableOpacity
                style={styles.videoBtn}
                activeOpacity={0.8}
                onPress={() => {
                  if (receta.video_valor) {
                    Linking.openURL(receta.video_valor).catch(() => {
                      Alert.alert('Error', 'No se pudo abrir el video');
                    });
                  }
                }}
              >
                <Text style={styles.videoBtnText}>Ver video</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.videoError}>
                Video no disponible (archivo local perdido)
              </Text>
            )}
          </View>
        )}

        <View style={styles.actions}>
          <Button
            title="Editar"
            onPress={() => router.push(`/recetas/nueva?id=${id}`)}
            variant="secondary"
            style={{ flex: 1 }}
          />
          <Button
            title="Borrar"
            onPress={handleDelete}
            variant="danger"
            loading={deleting}
            style={{ flex: 1 }}
          />
        </View>

        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  fotoImage: {
    width: '100%',
    height: 220,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
  },
  nombre: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: fontSize.xxl,
    color: colors.text,
  },
  section: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sectionTitle: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  label: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.md,
    color: colors.textSecondary,
  },
  value: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.md,
    color: colors.text,
  },
  categoriesSection: {
    marginTop: spacing.md,
  },
  categoriesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  categoryBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  categoryText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.sm,
    color: colors.primary,
  },
  descripcion: {
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.md,
    color: colors.text,
    lineHeight: 24,
  },
  videoBtn: {
    backgroundColor: colors.secondary,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  videoBtnText: {
    fontFamily: 'Nunito-Bold',
    fontSize: fontSize.md,
    color: '#fff',
  },
  videoError: {
    fontFamily: 'Nunito-Regular',
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  errorText: {
    fontFamily: 'Nunito-SemiBold',
    fontSize: fontSize.md,
    color: colors.error,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
});

import { Stack } from 'expo-router';
import { colors } from '@/lib/theme';

export default function CompraLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: 'Nunito-Bold' },
        headerTintColor: colors.text,
        headerBackTitle: 'Atrás',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="historial" options={{ headerShown: true, title: 'Historial' }} />
    </Stack>
  );
}

# AGENTS.md

## Stack

Expo SDK 58 + React Native 0.88 + TypeScript 6 (strict) + Expo Router (file-based routing) + Supabase (Postgres, Realtime, Storage). No monorepo. Package manager is npm.

## Commands

```bash
npm run dev          # Expo dev server (Expo Go or dev build)
npm run typecheck    # tsc --noEmit
npm run lint         # expo lint (eslint-config-expo, includes React Compiler rules)
npm run android      # Build & run a dev build on a USB device/emulator
npm run apk          # Release APK (arm64) copied to the Desktop (Windows, scripts/apk.mjs)
npm run build:web    # expo export --platform web
```

Native builds on Windows hit the 260-char path limit (Reanimated C++ + ninja 1.10 from the Android SDK's default CMake 3.22.1). `scripts/apk.mjs` writes `cmake.dir` (CMake 3.31.6, ninja 1.12, long-path aware) to `android/local.properties` after prebuild. Requires `sdkmanager "cmake;3.31.6"` and Windows LongPathsEnabled. `subst`/junctions don't work: Gradle mixes the real and mapped roots.

`android/` and `ios/` are not committed (CNG): they are generated from `app.json` by `expo prebuild`. Native config (icons, splash, permissions) goes in `app.json`, never in those folders. Icon source: `assets/icon.svg`.

`.npmrc` sets `legacy-peer-deps=true`: `@react-native-community/datetimepicker` declares `react-native-windows` as an optional peer that conflicts with the installed `react-native`.

No test framework is configured. There are no CI workflows or git hooks.

## Environment

Copy `.env.example` to `.env` and fill in the two Supabase keys:

```
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
```

The app crashes at startup if these are missing (`lib/supabase.ts` throws).

## Architecture

```
app/                 Expo Router screens (file-based routing)
  (tabs)/            Bottom tabs: calendario, recetas, compra
components/          Shared UI (Button, HojaModal) and feature components (calendario/)
lib/                 Supabase client, types, theme tokens, storage helpers
hooks/               Custom hooks (useLookups for cached Supabase lookups)
supabase/migrations/ SQL migrations (run via Supabase CLI, not the app)
```

- `app/index.tsx` redirects to `/calendario`. Three tabs: Calendario, Recetas, Compra.
- `compra/historial.tsx` is reached by tapping the "Compra" title (deliberately discreet).
- Path alias: `@/*` maps to project root (e.g. `@/lib/supabase`).

## Database & Backend

- All tables use RLS with full anonymous access (no auth). The app is designed for a single family.
- Every main screen subscribes to Supabase Realtime (`postgres_changes`) for live updates.
- Storage bucket `recetas-fotos` holds recipe images (5 MB, JPEG/PNG/WebP). Upload/delete helpers in `lib/storage.ts`.
- Lookup tables (`categorias_recetas`, `usuarios`) are fetched once and cached at module level in `hooks/useLookups.ts`.
- `eventos.quien` is `text[]` (one or more `usuarios.nombre`). "Todos" is only a UI shortcut, not a user.
- `lista_compra_log` is written by a trigger on `lista_compra` (añadido/borrado/marcado/desmarcado, not reorders) and self-purges entries older than 8 days. The app can only read it.

## Conventions

- **All UI text, variable names, and comments are in Spanish.** Keep new code in Spanish to match.
- Styling uses `StyleSheet.create` with centralized tokens from `lib/theme.ts` (primary color: `#7C2D3A`). No Tailwind, no CSS-in-JS.
- Font: Nunito (Regular, SemiBold, Bold, ExtraBold) loaded via `@expo-google-fonts/nunito`.
- Icons: `lucide-react-native`.
- Formatting: Prettier with single quotes, 2-space indent, bracket spacing (`.prettierrc`).
- Optimistic UI updates: state is mutated immediately, then persisted to Supabase.
- Keyboard: Android is edge-to-edge, so the window does NOT resize when the keyboard opens. Use `KeyboardAvoidingView behavior="padding"` on both platforms (`"height"` does nothing on Android). Bottom-sheet forms use `components/ui/HojaModal.tsx`, which already handles it.

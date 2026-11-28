// Genera el APK de release (arm64) y lo copia al Escritorio. Solo Windows.
// Usa CMake 3.31.6 del SDK de Android: el 3.22.1 por defecto trae ninja 1.10, que no
// soporta rutas de más de 260 caracteres y falla compilando el C++ de Reanimated.
// Instalar una vez: sdkmanager "cmake;3.31.6"
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const sdk = process.env.ANDROID_HOME || join(homedir(), 'AppData/Local/Android/Sdk');
const cmake = join(sdk, 'cmake', '3.31.6');
if (!existsSync(cmake)) {
  console.error(`Falta CMake 3.31.6 en ${cmake}. Instálalo con: sdkmanager "cmake;3.31.6"`);
  process.exit(1);
}

const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

run('npx expo prebuild -p android --no-install');
// sdk.dir también: sin ANDROID_HOME Gradle no encuentra el SDK
const ruta = (p) => p.replaceAll('\\', '/');
writeFileSync('android/local.properties', `sdk.dir=${ruta(sdk)}\ncmake.dir=${ruta(cmake)}\n`);
run('.\\gradlew.bat assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a', 'android');

const destino = join(homedir(), 'Desktop', 'houseto.apk');
copyFileSync('android/app/build/outputs/apk/release/app-release.apk', destino);
console.log(`\nAPK listo: ${destino}`);

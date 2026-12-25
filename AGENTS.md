# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

Proyek ini memakai **Expo SDK 58** (React Native 0.88, React 19.3). Jangan memakai
contoh kode dari SDK 57 atau lebih lama tanpa mengecek ulang API-nya.

Topik yang sering berubah dan wajib dicek di dokumentasi versi 58:

- `expo-image-manipulator`: `ImageManipulator.manipulate(uri)` → `resize`/`crop`
  → `renderAsync()` → `saveAsync({ format, compress })`.
- `expo-file-system`: API baru berbasis `File` (`new File(uri).arrayBuffer()`),
  bukan `readAsStringAsync`/`FileSystem.EncodingType`.
- `expo-brightness`: `getBrightnessAsync`/`setBrightnessAsync` untuk Android dan
  iOS; `restoreSystemBrightnessAsync` hanya Android.
- `expo-audio`: `useAudioPlayer` + `createAudioPlayer`; iOS butuh
  `playsInSilentMode` agar ding terdengar saat mode senyap.
- `expo-router` typed routes: menambah/memindah file di `src/app` akan
  meregenerasi tipe route saat `expo start`/`expo export`.

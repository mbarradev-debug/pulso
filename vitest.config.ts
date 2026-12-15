import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Los tests corren en la zona horaria de los usuarios de Pulso, no en la de la
// maquina: asi un error de fechas que solo aparece en Chile (por ejemplo, un
// dato a medianoche UTC que cae en el dia anterior) tambien aparece aqui y en
// CI, que corre en UTC. Se fija antes de que los workers arranquen, porque los
// Intl.DateTimeFormat se crean al importar los modulos.
process.env.TZ = 'America/Santiago';

export default defineConfig({
  plugins: [react()],
  // Resuelve el alias @/ de tsconfig.json con la opcion nativa de Vite.
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        // jsdom por defecto usa url: "about:blank" (origen opaco), donde
        // localStorage no esta disponible. useFavoritos depende de localStorage.
        url: 'http://localhost:3000',
      },
    },
    setupFiles: ['./vitest-setup.ts'],
    // e2e/**/*.spec.ts son tests de Playwright (otro test runner, otro API de
    // test/expect): excluidos para que Vitest no intente correrlos.
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
});

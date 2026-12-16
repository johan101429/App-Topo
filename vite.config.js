import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Rutas relativas: la app funciona aunque no se sirva desde la raíz del sitio.
  base: "./",
});

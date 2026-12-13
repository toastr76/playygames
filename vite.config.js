import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  /* supabase-js bringt ~260 kB mit; die App bleibt bewusst ein einziges Bundle (kein Nachladen unterwegs). */
  build: { chunkSizeWarningLimit: 800 },
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  optimizeDeps: {
    include: [
      'lucide-react',
      'three',
      'three/examples/jsm/controls/OrbitControls.js',
      'topojson-client',
    ],
  },
});

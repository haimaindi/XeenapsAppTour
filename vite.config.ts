import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(() => {
  return {
    resolve: {
      dedupe: ['react', 'react-dom', 'react-router-dom', 'react-router'],
      alias: {
        '@': path.resolve(__dirname, './src'),
        '@ui': path.resolve(__dirname, './src/ui'),
        '@logic': path.resolve(__dirname, './src/logic'),
        '@modules': path.resolve(__dirname, './src/modules'),
      },
    },
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
    },
    build: {
      target: 'es2022',
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 2000,
      reportCompressedSize: false,
      rollupOptions: {
        maxParallelFileOps: 2,
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('pdfjs-dist')) return 'vendor-pdfjs';
            if (
              id.includes('pptxgenjs') ||
              id.includes('jszip') ||
              id.includes('mammoth') ||
              id.includes('xlsx')
            ) {
              return 'vendor-office';
            }
            if (id.includes('@xyflow')) return 'vendor-xyflow';
            if (id.includes('chart.js') || id.includes('react-chartjs-2')) {
              return 'vendor-charts';
            }
            if (id.includes('katex')) return 'vendor-katex';
          },
        },
      },
    },
  };
});

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // caminhos relativos: o build funciona em qualquer endereço (ex.: GitHub Pages)
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500 },
})

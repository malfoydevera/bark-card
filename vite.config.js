import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',    // Listen on all available network interfaces
    port: 5174,         // Using a different port to avoid conflicts
    strictPort: false,  // Allow Vite to try another port if 5174 is taken
    watch: {
      usePolling: true  // Better for network shares and containers
    }
  },
  preview: {
    host: '0.0.0.0',
    port: 5174          // Updated preview port to match
  }
})

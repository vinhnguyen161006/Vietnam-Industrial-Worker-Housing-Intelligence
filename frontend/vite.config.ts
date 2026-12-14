import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'zrender', test: /node_modules[\\/]zrender[\\/]/, priority: 30 },
            { name: 'echarts-components', test: /node_modules[\\/]echarts[\\/]lib[\\/]component[\\/]/, priority: 25 },
            { name: 'echarts', test: /node_modules[\\/]echarts[\\/]/, priority: 20 },
            { name: 'leaflet', test: /node_modules[\\/](leaflet|react-leaflet)[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
})

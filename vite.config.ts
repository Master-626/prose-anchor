import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/prose-anchor/',
  plugins: [react()],
  test: { environment: 'jsdom', css: { include: [/style\.css/u] } },
})

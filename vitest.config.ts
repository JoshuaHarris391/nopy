import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/__tests__/setup.ts'],
    // Vitest blanks CSS files unless told otherwise; the contrast test reads the real one.
    css: { include: [/index\.css/] },
  },
})

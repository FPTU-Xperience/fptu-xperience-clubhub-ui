import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(() => {
  return {
  plugins: [react()],
  // V2 is the only application shell. Load its styles with the document so a
  // cancelled lazy CSS preload cannot reject the entire route tree on reload.
  build: { cssCodeSplit: false },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
      },
    },
  },
  server: {
    open: '/',
    watch: {
      // Browser QA artifacts contain files that Chrome locks on Windows.
      ignored: ['**/.tmp/**'],
    },
  }
  };
})

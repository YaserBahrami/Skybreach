import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // The isolated Rapier compatibility module contains a base64 WASM binary.
    chunkSizeWarningLimit: 4450,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules\/three\// },
            { name: 'rapier', test: /node_modules\/@dimforge\// },
          ],
        },
      },
    },
  },
})

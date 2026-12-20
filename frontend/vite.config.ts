// Adapted from Appleseum v1.2.1 for a file-only WKWebView.
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    target: 'safari16',
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false, format: 'iife' } }
  }
})

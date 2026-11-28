import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';

export default defineConfig(({ command, isPreview }) => ({
  base: './',
  plugins: command === 'serve' && !isPreview ? [basicSsl()] : [],
}));

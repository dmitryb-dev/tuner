import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vite';
import { offlineSupportPlugin } from './build/offlineSupport.ts';

export default defineConfig(({ command, isPreview }) => {
  const isDevelopmentServer = command === 'serve' && !isPreview;

  return {
    // GitHub Pages serves project sites beneath the repository path.
    base: './',
    plugins: [isDevelopmentServer && basicSsl(), offlineSupportPlugin()],
  };
});

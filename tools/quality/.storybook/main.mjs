import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default {
  framework: '@storybook/react-vite',
  stories: ['../*.stories.jsx'],
  core: { disableTelemetry: true },
  async viteFinal(config) {
    config.resolve ??= {}
    config.plugins ??= []
    config.resolve.alias = { ...config.resolve.alias, '@': fileURLToPath(new URL('../../../src', import.meta.url)) }
    config.resolve.dedupe = ['react', 'react-dom']
    config.plugins.push(tailwindcss())
    return config
  },
}

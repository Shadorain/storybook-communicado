/**
 * Storybook preset. Registers only under `storybook dev`: notes need the dev
 * server's API, so a static build gets nothing.
 */

const path = require('node:path');
const fs = require('node:fs');

// A git checkout without a build would otherwise fail deep in Storybook's boot with "Cannot find module".
const missing = ['server.cjs', 'manager.mjs', 'preview.mjs'].filter((f) => !fs.existsSync(path.join(__dirname, 'dist', f)));
if (missing.length) {
  throw new Error(`[storybook-communicado] dist/ is missing ${missing.join(', ')}; run \`npm install && npm run build\` in the addon, then restart Storybook.`);
}

const server = () => require('./dist/server.cjs');
const isDev = (options) => options?.configType === 'DEVELOPMENT';

module.exports = {
  managerEntries: (entries = [], options) => (isDev(options) ? [...entries, path.join(__dirname, 'dist', 'manager.mjs')] : entries),
  previewAnnotations: (entries = [], options) => (isDev(options) ? [...entries, path.join(__dirname, 'dist', 'preview.mjs')] : entries),

  // A linked install can resolve its own React copy next to the consumer's ("Invalid hook call").
  viteFinal: (config) => {
    config.resolve ??= {};
    config.resolve.dedupe = [...new Set([...(config.resolve.dedupe ?? []), 'react', 'react-dom'])];
    return config;
  },

  experimental_devServer: (app, options) => {
    server().devServerHook(app, options);
    return app;
  },
  experimental_serverChannel: (channel) => {
    server().serverChannelHook(channel);
    return channel;
  },
};

import { defineConfig } from 'tsup';

// Provided by Storybook's manager and preview runtimes; bundling a second copy breaks React element identity.
const storybookProvided = ['react', 'react-dom', '@storybook/icons', 'react/jsx-runtime', 'react-dom/client', /^storybook\/.*/];

// Both configs write to dist/ in parallel, so neither may clean it; the build script removes dist/ first.
export default [
  defineConfig({
    entry: { manager: 'src/manager/index.tsx', preview: 'src/preview/index.ts' },
    format: ['esm'],
    platform: 'browser',
    clean: false,
    external: storybookProvided,
    noExternal: ['@medv/finder'],
    outExtension: () => ({ js: '.mjs' }),
    esbuildOptions(options) {
      // Classic transform: the automatic runtime would import our react/jsx-runtime instead of Storybook's React.
      options.jsx = 'transform';
    },
  }),
  defineConfig({
    entry: { server: 'src/server/routes.ts' },
    format: ['cjs'],
    platform: 'node',
    target: 'node22',
    clean: false,
    outExtension: () => ({ js: '.cjs' }),
    splitting: false,
  }),
];

import { defineConfig } from 'tsup';

// Bundles the modules under test from src/ so node:test can import them without a TypeScript loader.
const shared = { outDir: 'test/.build', clean: false, silent: true } as const;

export default [
  defineConfig({
    ...shared,
    entry: {
      hotkeys: 'src/shared/hotkeys.ts',
      cascade: 'src/shared/cascade.ts',
      context: 'src/shared/context.ts',
      outbox: 'src/shared/outbox.ts',
      panelToggle: 'src/shared/panelToggle.ts',
      recall: 'src/shared/recall.ts',
      restore: 'src/shared/restore.ts',
      markdown: 'src/shared/markdown.ts',
      author: 'src/shared/author.ts',
      mentions: 'src/shared/mentions.ts',
      hittest: 'src/preview/hittest.ts',
      snapshot: 'src/preview/snapshot.ts',
      anchor: 'src/preview/anchor.ts',
    },
    format: ['esm'],
    platform: 'browser',
    noExternal: ['@medv/finder'],
    outExtension: () => ({ js: '.mjs' }),
  }),
  defineConfig({
    ...shared,
    entry: { server: 'src/server/routes.ts', digest: 'src/server/digest.ts' },
    format: ['cjs'],
    platform: 'node',
    target: 'node22',
    outExtension: () => ({ js: '.cjs' }),
  }),
];

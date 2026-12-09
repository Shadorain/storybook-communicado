/**
 * storybook-communicado — Storybook preset entry.
 *
 * Dev server only: `storybook dev` gets the manager panel, the preview layer,
 * the /communicado/api middleware (experimental_devServer) and the live
 * broadcast (experimental_serverChannel). A static `storybook build` gets
 * nothing — notes need the server.
 */

const path = require('node:path');
const fs = require('node:fs');

// Fresh-clone / vendored-install guard: dist/ is a build artifact, and in the
// most common vendoring layouts (consumer repo ignores dist/, or a file:
// install before the prepare hook ran) a clean checkout has none of the
// preset's targets. Storybook then dies with a bare
//   "Cannot find module './dist/server.cjs'"
// deep inside its boot — nothing points at the actual missing step. Fail
// FAST with ONE actionable message at config-load time instead (the same
// treatment checkSbVersion gives an unsupported Storybook). We deliberately
// do NOT auto-spawn a build from here — a surprise compiler run inside a
// dev-server boot is worse than a clear ask.
const DIST_ENTRIES = ['dist/server.cjs', 'dist/manager.mjs', 'dist/preview.mjs'];
const missingDist = DIST_ENTRIES.filter((rel) => !fs.existsSync(path.join(__dirname, rel)));
if (missingDist.length) {
  const message = [
    '[storybook-communicado] the addon is not built yet — dist/ is missing',
    `  missing: ${missingDist.join(', ')}`,
    '  Fix (one-time per fresh clone):',
    '    npm install         # if node_modules is absent',
    '    npm run build       # tsup → dist/server.cjs + dist/manager.mjs + dist/preview.mjs',
    '  then restart storybook dev.',
  ].join('\n');
  console.error(message);
  throw new Error(message);
}

const server = () => require('./dist/server.cjs');

/* dogfood #11: the experimental hooks below (experimental_devServer /
 * experimental_serverChannel) do not exist before Storybook 9.1.16. On SB 8.x
 * this preset would load fine and then silently do NOTHING — no API, no panel,
 * no error. Fail loudly at config-load time instead, naming the reason. */
function sbVersion() {
  // resolve the CONSUMER's storybook (peer dep): hoisted installs resolve
  // from the addon dir; pnpm/monorepo layouts may only resolve from cwd.
  for (const base of [__dirname, process.cwd(), path.resolve(process.cwd(), '..')]) {
    try {
      return require(path.join(base, 'node_modules', 'storybook', 'package.json')).version;
    } catch {
      /* try next */
    }
  }
  return null;
}

function checkSbVersion() {
  const v = sbVersion();
  if (!v) return; // unresolvable — let the hooks decide; the manager still loads
  const parts = v.split('.').map((n) => parseInt(n, 10));
  const maj = parts[0] || 0;
  const min = parts[1] || 0;
  const patch = parts[2] || 0;
  const ok = maj > 9 || (maj === 9 && (min > 1 || (min === 1 && patch >= 16)));
  if (!ok) {
    throw new Error(
      `[storybook-communicado] requires Storybook >= 9.1.16 (found ${v}): the experimental_devServer + experimental_serverChannel hooks it mounts on do not exist in this version, so the addon would silently do nothing (no API, no panel). Upgrade Storybook (10.x recommended), or remove "storybook-communicado" from addons in main.ts.`,
    );
  }
}
checkSbVersion();

const isDev = (options) => options?.configType === 'DEVELOPMENT';

module.exports = {
  managerEntries: (entries = [], options) => (isDev(options) ? [...entries, path.join(__dirname, 'dist', 'manager.mjs')] : entries),
  previewAnnotations: (entries = [], options) => (isDev(options) ? [...entries, path.join(__dirname, 'dist', 'preview.mjs')] : entries),

  /**
   * Guarantee a single React instance: when this addon is linked from a
   * workspace (file:/link:) its own node_modules can shadow the consumer's
   * react → "Invalid hook call / reading 'useState' of null" in the preview.
   * resolve.dedupe pins react + react-dom to the project root.
   */
  viteFinal: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.dedupe = [
      ...new Set([...(config.resolve.dedupe ?? []), 'react', 'react-dom']),
    ];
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

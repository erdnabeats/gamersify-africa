// Bundles the API into one file that Supabase can run.
import path from 'node:path';
import { build } from 'esbuild';

const here = file => path.resolve(import.meta.dirname, '../backend/supabase', file);

// Node features the bundled packages expect. Supabase does not let a function
// change its environment, so the bundle works on a copy.
const banner = `
import { createRequire as __createRequire } from 'node:module';
import { Buffer } from 'node:buffer';
import __process from 'node:process';
const require = __createRequire(import.meta.url);
const __dirname = '/';
const __filename = '/index.js';
const __env = { ...__process.env };
const process = new Proxy(__process, {
  get(target, key) {
    if (key === 'env') return __env;
    const value = Reflect.get(target, key, target);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});`;

const result = await build({
  entryPoints: [here('function.ts')],
  outfile: 'supabase/functions/api/index.js',
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  target: 'es2022',
  metafile: true,
  alias: { argon2: here('argon2.ts'), ioredis: here('ioredis.ts') },
  external: ['pg-native'],
  banner: { js: banner },
  plugins: [{
    name: 'supabase-storage',
    setup(b) {
      b.onResolve({ filter: /\/storage$/ }, args => (args.importer.includes(`${path.sep}node_modules${path.sep}`) ? null : { path: here('storage.ts') }));
    },
  }],
});

const [size] = Object.values(result.metafile.outputs).map(o => o.bytes);
console.log(`supabase/functions/api/index.js: ${(size / 1e6).toFixed(1)} MB`);

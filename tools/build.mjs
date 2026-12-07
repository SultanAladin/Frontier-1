// Bundles the level into one self-contained HTML file (open it straight from
// disk — no server, no network, no external assets).
//
//   node tools/build.mjs
//
// Output: frontier-1.html
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = path.join(root, 'vendor/three/three.module.js');
const addons = path.join(root, 'vendor/three/addons');
const cannon = path.join(root, 'vendor/cannon/cannon-es.js');

const vendorPlugin = {
  name: 'vendor-alias',
  setup(build) {
    build.onResolve({ filter: /^three$/ }, () => ({ path: three }));
    build.onResolve({ filter: /^three\/addons\// }, (args) => ({
      path: path.join(addons, args.path.slice('three/addons/'.length)),
    }));
    build.onResolve({ filter: /^cannon-es$/ }, () => ({ path: cannon }));
  },
};

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  write: false,
  format: 'esm',
  target: ['es2022'],
  minify: true,
  legalComments: 'none',
  plugins: [vendorPlugin],
  logLevel: 'info',
});

const js = result.outputFiles[0].text;
const html = await readFile(path.join(root, 'index.html'), 'utf8');

const inline = html
  .replace(/<script type="importmap">[\s\S]*?<\/script>\s*/m, '')
  .replace(
    /<script type="module">[\s\S]*?<\/script>/m,
    () => '<script type="module">\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>',
  );

const out = path.join(root, 'frontier-1.html');
await writeFile(out, inline);
console.log(`wrote ${out} (${(inline.length / 1024 / 1024).toFixed(2)} MB)`);

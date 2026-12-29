// Builds the package into dist/: the player as one module, with three.js left for the page to bring,
// the `./file` and `./shared` entries for servers, `./portrait` and `./brands` for pages (the player takes its brands from there), and `./files` for what writes files and starts programs in Node.js. Record, looks, scene and host's reading of shared files are built in.
// The player's sounds go beside it, in sounds/.
// First it copies the Lobe Icons marks that brands.ts names into src/marks.json. Beside the modules it writes the licences
// of what is built in (notices.ts): as data, and as the text each module points to.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { build, type Plugin } from 'esbuild';
import { BRANDS } from './src/brands.ts';
import { asText, filesBuiltIn, noticesOf, NOTICES, SOUND_NOTICES, together } from './src/notices.ts';

const HERE = import.meta.dirname, DIST = join(HERE, 'dist'), TYPES = join(DIST, 'types');
const BUILT_IN: Record<string, string> = {
  '@jacklings/record': 'record/src/index.js', '@jacklings/looks': 'looks/src/index.js', '@jacklings/scene': 'scene/src/index.js', '@jacklings/host': 'host/src/index.js', '@jacklings/engine/files': 'engine/src/files.js', '@jacklings/engine/found': 'engine/src/found.js', '@jacklings/engine/places': 'engine/src/places.js',
};

const require = createRequire(import.meta.url);
const ICONS = join(dirname(require.resolve('@lobehub/icons-static-svg/package.json')), 'icons');
const marks = Object.fromEntries(BRANDS.flatMap(([, { mark }]) => (mark ? [[mark, readFileSync(join(ICONS, `${mark}.svg`), 'utf8')]] : [])));
const MARKS = join(HERE, 'src', 'marks.json'), marksNow = `${JSON.stringify(marks, null, 2)}\n`;
// Saved only when it changed: when the source was saved says how new the SDK is (recorder/src/checkout.ts).
if (!existsSync(MARKS) || readFileSync(MARKS, 'utf8') !== marksNow) writeFileSync(MARKS, marksNow);

/** The brands and their marks are in one module, brands.js, which the others import. */
const brandsApart: Plugin = {
  name: 'brands-apart',
  setup: ({ onResolve }) => onResolve({ filter: /\/brands\.ts$/ }, ({ kind }) => (kind === 'entry-point' ? undefined : { path: './brands.js', external: true })),
};

rmSync(DIST, { recursive: true, force: true });
const { metafile } = await build({
  metafile: true, absWorkingDir: HERE,
  entryPoints: { player: join(HERE, 'src', 'index.ts'), file: join(HERE, 'src', 'file.ts'), shared: join(HERE, 'src', 'shared.ts'), portrait: join(HERE, 'src', 'portrait.ts'), brands: join(HERE, 'src', 'brands.ts') }, outdir: DIST, bundle: true, format: 'esm',
  target: 'es2022', external: ['three', 'three/*'], minify: true, plugins: [brandsApart],
  legalComments: 'none', footer: { js: '/*! For license information please see player.js.LEGAL.txt */' },
});
await build({ entryPoints: ['notices.ts', 'files.ts'].map(name => join(HERE, 'src', name)), outdir: DIST, bundle: true, platform: 'node', format: 'esm', target: 'node24' });
cpSync(join(HERE, 'src', 'sounds'), join(DIST, 'sounds'), { recursive: true });
const notices = together(noticesOf([...filesBuiltIn(metafile, HERE), join(ICONS, 'package.json')]), SOUND_NOTICES);
writeFileSync(join(HERE, NOTICES), JSON.stringify(notices));
writeFileSync(join(DIST, 'player.js.LEGAL.txt'), asText(notices));
execFileSync(process.execPath, [join(dirname(require.resolve('typescript/package.json')), 'bin', 'tsc'), '-p', join(HERE, 'tsconfig.build.json')], { stdio: 'inherit' });
for (const name of readdirSync(TYPES, { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.d.ts'))) {
  const file = join(TYPES, name), to = (target: string) => { const path = relative(dirname(file), join(TYPES, target)); return path.startsWith('.') ? path : `./${path}`; };
  writeFileSync(file, readFileSync(file, 'utf8')
    .replace(/(['"])(@jacklings\/[a-z/]+)\1/g, (whole, quote: string, name: string) => (BUILT_IN[name] ? `${quote}${to(BUILT_IN[name])}${quote}` : whole))
    .replace(/((?:from|import\() ?['"]\.{1,2}\/[^'"]+)\.ts(['"])/g, '$1.js$2'));
}
console.log(`Built ${DIST}`);

// Run after npm ci in HazzatApp/packages/learning-engine. No repository access needed by website builds.
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const base = resolve(process.argv[2]);
const require = createRequire(resolve(base, 'package.json'));
const Ajv = require('ajv/dist/2020');
const ajv = new Ajv({
  code: { source: true },
  strictTypes: false,
  strictRequired: false,
  ownProperties: true,
});
require('ajv-formats')(ajv);
const schema = JSON.parse(
  readFileSync(resolve(base, '../../docs/learning-mode/learning-studio.schema.json'), 'utf8'),
);
ajv.addSchema({ $defs: schema.$defs, $ref: '#/$defs/playback' }, 'playback');
const files = [
  'model',
  'canvas',
  'clock',
  'discovery',
  'ink',
  'motion',
  'practice',
  'renderer',
  'switch',
  'validate',
  'shape.d',
];
for (const file of files)
  writeFileSync(
    'vendor/learning/' + file + '.ts',
    readFileSync(resolve(base, 'src', file + '.ts'), 'utf8')
      // Website module resolution (including Jest) uses extensionless TS imports.
      .replace(/from '(\.\/\w+)\.js'/g, "from '$1'")
      // Give the website repeat picker access to the same traces as the laser.
      .replace('    setAppearance, reflow, selectTarget,',
        '    setAppearance, reflow, selectTarget,\n    selectionTarget: (id: string) => targets.get(id),')
      // TypeScript 4.9's DOM types predate ScrollBehavior.instant.
      .replace("'instant':'smooth'", "'instant' as ScrollBehavior:'smooth'"),
  );
// Only public playback is accepted by the website. Avoid runtime code generation.
require('esbuild').buildSync({
  stdin: {
    contents: require('ajv/dist/standalone').default(ajv, { playback: 'playback' }),
    resolveDir: base,
  },
  platform: 'browser',
  format: 'esm',
  bundle: true,
  minify: true,
  outfile: 'vendor/learning/shape.js',
});

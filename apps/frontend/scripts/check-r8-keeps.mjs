// Fails when R8 renamed or removed a class the app loads by name at runtime.
//
// Usage: node scripts/check-r8-keeps.mjs <mapping.txt> <capacitor.plugins.json>
//
// Capacitor's PluginManager loads every plugin with Class.forName() on the
// "classpath" strings in assets/capacitor.plugins.json, which R8 never reads.
// If a keep rule stops covering one (a plugin added without consumer rules, a
// rule deleted from proguard-rules.pro), the release build still succeeds and
// the app starts, but the plugin is "not implemented on android" at runtime
// and nothing turns red. In mapping.txt a kept class reads "X -> X:"; a renamed
// class reads "X -> y:"; a removed class is absent. Only the first passes.
import { readFileSync } from 'node:fs';

const [mappingPath, pluginsPath] = process.argv.slice(2);
if (!mappingPath || !pluginsPath) {
  console.error('usage: check-r8-keeps.mjs <mapping.txt> <capacitor.plugins.json>');
  process.exit(2);
}

const mapping = new Map();
for (const line of readFileSync(mappingPath, 'utf8').split('\n')) {
  const m = /^(\S+) -> (\S+):$/.exec(line);
  if (m) mapping.set(m[1], m[2]);
}
if (mapping.size === 0) {
  console.error(`no class lines in ${mappingPath}: not an R8 mapping file`);
  process.exit(1);
}

const plugins = JSON.parse(readFileSync(pluginsPath, 'utf8')).map((p) => p.classpath);
// The bridge itself: the activity, the JavaScript interface and the loader.
const required = [
  'com.scanaction.app.MainActivity',
  'com.getcapacitor.MessageHandler',
  'com.getcapacitor.PluginManager',
  ...plugins,
];

let failed = 0;
for (const name of required) {
  const out = mapping.get(name);
  if (out === name) {
    console.log(`kept     ${name}`);
  } else {
    failed++;
    console.log(out ? `RENAMED  ${name} -> ${out}` : `REMOVED  ${name}`);
  }
}
console.log(`${required.length - failed}/${required.length} kept (${plugins.length} plugins from ${pluginsPath})`);
process.exit(failed ? 1 : 0);

import fs from 'node:fs/promises';

const paths = {
  main: 'src/main.js',
  features: 'src/features.js',
  enhancements: 'src/enhancements.js',
  css: 'src/style.css',
  serviceWorker: 'public/sw.js',
  html: 'index.html'
};
const files = Object.fromEntries(await Promise.all(
  Object.entries(paths).map(async ([key, path]) => [key, await fs.readFile(path, 'utf8')])
));
const fail = (message) => {
  console.error('WAQTI quality check failed: ' + message);
  process.exitCode = 1;
};
const pass = (message) => console.log('✓ ' + message);

function parseNames(value) {
  return value.split(',').map((part) => part.trim()).filter(Boolean)
    .map((part) => part.split(/\\s+as\\s+/i)[0].trim());
}

const exportNames = new Set([
  ...[...files.features.matchAll(/export\\s+(?:async\\s+)?function\\s+([A-Za-z_$][\\w$]*)/g)].map((m) => m[1]),
  ...[...files.enhancements.matchAll(/export\\s+(?:async\\s+)?function\\s+([A-Za-z_$][\\w$]*)/g)].map((m) => m[1])
]);

const imports = [...files.main.matchAll(/import\\s*\\{([\\s\\S]*?)\\}\\s*from\\s*['"]\\.\\/(features|enhancements)\\.js['"]/g)];
const importedNames = [];
for (const match of imports) {
  for (const name of parseNames(match[1])) {
    importedNames.push(name);
    if (!exportNames.has(name)) fail('Missing export "' + name + '" from ' + match[2] + '.js');
  }
}
if (!importedNames.length) fail('Feature modules are not imported by the application entry point.');
else pass('Feature module imports resolve.');

const combinedSource = files.main + '\\n' + files.features;
const actions = new Set([...combinedSource.matchAll(/data-action\\s*=\\s*["']([^"']+)["']/g)].map((m) => m[1]));
const handlers = new Set([...files.main.matchAll(/case\\s+['"]([^'"]+)['"]\\s*:/g)].map((m) => m[1]));
for (const action of actions) {
  if (!handlers.has(action)) fail('No click handler for data-action "' + action + '".');
}
if (actions.size) pass('All ' + actions.size + ' declared actions have click handlers.');

const tabs = new Set([...combinedSource.matchAll(/data-tab\\s*=\\s*["']([^"']+)["']/g)].map((m) => m[1]));
for (const tab of tabs) {
  if (!files.main.includes("activeTab === '" + tab + "'")) fail('No rendered page for tab "' + tab + '".');
}
if (tabs.size) pass('All ' + tabs.size + ' navigation tabs have a rendered page.');

const focusPollers = [...files.main.matchAll(/setInterval\\(syncFocusTimer,/g)].length;
if (files.main.includes('setInterval(syncFocusTimer, 500)') || focusPollers !== 1) {
  fail('Focus timer must use one active-session poller, not a permanent duplicate poller.');
} else {
  pass('Focus timer has no permanent duplicate polling loop.');
}

if ((files.main.match(/syncHomeWidget\\(/g) || []).length > 1) {
  fail('Home widget updates must be debounced through one bridge call site.');
} else {
  pass('Home widget updates are routed through one debounced call site.');
}

if (!files.serviceWorker.includes("key.startsWith(CACHE_PREFIX)")) {
  fail('Service worker cache cleanup must be scoped to WAQTI-prefixed caches.');
} else {
  pass('Service worker cache cleanup is scoped to WAQTI.');
}

if (/fonts\\.googleapis\\.com|fonts\\.gstatic\\.com/.test(files.css + files.html)) {
  fail('A remote font dependency remains in the offline-first interface.');
} else {
  pass('No remote font dependency is required.');
}

if (/transition\\s*:\\s*all\\b/i.test(files.css)) fail('Avoid broad transition: all declarations.');
else pass('Motion styles avoid transition: all.');

if (process.exitCode) console.error('One or more quality checks failed.');
else console.log('WAQTI quality checks passed.');

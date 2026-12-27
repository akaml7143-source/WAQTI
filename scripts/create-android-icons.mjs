import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const source = '1798409222716.jpg';
const res = 'android/app/src/main/res';
const densities = {
  mdpi: 1,
  hdpi: 1.5,
  xhdpi: 2,
  xxhdpi: 3,
  xxxhdpi: 4
};

await fs.access(source);

async function makeLauncherIcon(size, output) {
  await sharp(source)
    .rotate()
    .resize(size, size, { fit: 'contain', background: '#11182f' })
    .png()
    .toFile(output);
}

async function makeAdaptiveForeground(canvasSize, output) {
  // Android adaptive icons reserve an outer safe zone; keep the entire WAQTI
  // logo inside it so launchers do not crop its rounded-square edge or label.
  const artworkSize = Math.round(canvasSize * 0.68);
  const artwork = await sharp(source)
    .rotate()
    .resize(artworkSize, artworkSize, {
      fit: 'contain',
      background: { r: 17, g: 24, b: 47, alpha: 1 }
    })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: canvasSize,
      height: canvasSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  })
    .composite([{
      input: artwork,
      left: Math.round((canvasSize - artworkSize) / 2),
      top: Math.round((canvasSize - artworkSize) / 2)
    }])
    .png()
    .toFile(output);
}

// Replace both legacy raster icons AND the adaptive foreground assets.
// Capacitor creates mipmap-*/ic_launcher_foreground.png with its own blue
// mark. Previously only drawable/ic_launcher_foreground.png was replaced,
// leaving the default Capacitor foreground in the mipmap directories.
for (const [density, scale] of Object.entries(densities)) {
  const dir = path.join(res, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const launcherSize = 48 * scale;
  const adaptiveSize = 108 * scale;

  await makeLauncherIcon(launcherSize, path.join(dir, 'ic_launcher.png'));
  await makeLauncherIcon(launcherSize, path.join(dir, 'ic_launcher_round.png'));
  await makeAdaptiveForeground(adaptiveSize, path.join(dir, 'ic_launcher_foreground.png'));
}

// Keep a drawable copy too, for resource templates that reference drawable.
const drawable = path.join(res, 'drawable');
const values = path.join(res, 'values');
const adaptive = path.join(res, 'mipmap-anydpi-v26');
await Promise.all([
  fs.mkdir(drawable, { recursive: true }),
  fs.mkdir(values, { recursive: true }),
  fs.mkdir(adaptive, { recursive: true })
]);
await makeAdaptiveForeground(432, path.join(drawable, 'ic_launcher_foreground.png'));

await fs.writeFile(
  path.join(values, 'waqti_launcher.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="waqti_launcher_background">#11182F</color></resources>\n'
);

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/waqti_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>\n`;
await fs.writeFile(path.join(adaptive, 'ic_launcher.xml'), adaptiveXml);
await fs.writeFile(path.join(adaptive, 'ic_launcher_round.xml'), adaptiveXml);

// Force the Android manifest to use the WAQTI launcher resource names.
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let manifest = await fs.readFile(manifestPath, 'utf8');
const applicationMatch = manifest.match(/<application\\b[^>]*>/);
if (!applicationMatch) throw new Error('لم يتم العثور على عنصر application في AndroidManifest.xml.');
let applicationTag = applicationMatch[0];
for (const [attribute, value] of [
  ['android:icon', '@mipmap/ic_launcher'],
  ['android:roundIcon', '@mipmap/ic_launcher_round']
]) {
  const escaped = attribute.replace(':', '\\:');
  const pattern = new RegExp(escaped + '="[^"]*"');
  if (pattern.test(applicationTag)) applicationTag = applicationTag.replace(pattern, `${attribute}="${value}"`);
  else applicationTag = applicationTag.replace(/>$/, ` ${attribute}="${value}">`);
}
manifest = manifest.replace(applicationMatch[0], applicationTag);
await fs.writeFile(manifestPath, manifest);

// Fail the workflow early if the Capacitor placeholder foreground survived.
for (const density of Object.keys(densities)) {
  const foreground = path.join(res, `mipmap-${density}`, 'ic_launcher_foreground.png');
  const metadata = await sharp(foreground).metadata();
  if (!metadata.width || !metadata.height) throw new Error(`أيقونة adaptive غير صالحة: ${foreground}`);
}
console.log('تم استبدال أيقونات Android العادية والتكيفية، وضبط AndroidManifest.xml على أيقونة وقتي.');

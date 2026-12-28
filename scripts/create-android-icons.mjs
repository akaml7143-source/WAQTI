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
    .resize(size, size, { fit: 'contain', background: '#F5EBD8' })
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
      background: { r: 245, g: 235, b: 216, alpha: 1 }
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
const applicationStart = manifest.indexOf('<application');
if (applicationStart < 0) throw new Error('لم يتم العثور على عنصر application في AndroidManifest.xml.');
const applicationEnd = manifest.indexOf('>', applicationStart);
if (applicationEnd < 0) throw new Error('تعذر قراءة عنصر application في AndroidManifest.xml.');
let applicationTag = manifest.slice(applicationStart, applicationEnd + 1);

function setManifestAttribute(tag, name, value) {
  const marker = name + '=';
  const attributeStart = tag.indexOf(marker);
  if (attributeStart >= 0) {
    const quoteStart = tag.indexOf('"', attributeStart + marker.length);
    const quoteEnd = tag.indexOf('"', quoteStart + 1);
    if (quoteStart < 0 || quoteEnd < 0) throw new Error(`قيمة غير صالحة للسمة ${name} في AndroidManifest.xml.`);
    return tag.slice(0, quoteStart + 1) + value + tag.slice(quoteEnd);
  }
  return tag.slice(0, -1) + ` ${name}="${value}">`;
}

applicationTag = setManifestAttribute(applicationTag, 'android:icon', '@mipmap/ic_launcher');
applicationTag = setManifestAttribute(applicationTag, 'android:roundIcon', '@mipmap/ic_launcher_round');
manifest = manifest.slice(0, applicationStart) + applicationTag + manifest.slice(applicationEnd + 1);


// Fail the workflow early if the Capacitor placeholder foreground survived.
for (const density of Object.keys(densities)) {
  const foreground = path.join(res, `mipmap-${density}`, 'ic_launcher_foreground.png');
  const metadata = await sharp(foreground).metadata();
  if (!metadata.width || !metadata.height) throw new Error(`أيقونة adaptive غير صالحة: ${foreground}`);
}
console.log('تم استبدال أيقونات Android العادية والتكيفية، وضبط AndroidManifest.xml على أيقونة وقتي.');

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const source = '1798409222716.jpg';
const res = 'android/app/src/main/res';
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

await fs.access(source);
for (const [density, size] of Object.entries(sizes)) {
  const dir = path.join(res, `mipmap-${density}`);
  await fs.mkdir(dir, { recursive: true });
  const icon = sharp(source).rotate().resize(size, size, { fit: 'contain', background: '#11182f' });
  await icon.clone().png().toFile(path.join(dir, 'ic_launcher.png'));
  await icon.clone().png().toFile(path.join(dir, 'ic_launcher_round.png'));
}

const drawable = path.join(res, 'drawable');
const values = path.join(res, 'values');
const adaptive = path.join(res, 'mipmap-anydpi-v26');
await Promise.all([fs.mkdir(drawable, { recursive: true }), fs.mkdir(values, { recursive: true }), fs.mkdir(adaptive, { recursive: true })]);

await sharp(source).rotate()
  .resize(432, 432, { fit: 'contain', background: { r: 17, g: 24, b: 47, alpha: 0 } })
  .png()
  .toFile(path.join(drawable, 'ic_launcher_foreground.png'));

await fs.writeFile(path.join(values, 'waqti_launcher.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="waqti_launcher_background">#11182F</color></resources>\n');

const adaptiveXml = (name) => `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/waqti_launcher_background"/><foreground android:drawable="@drawable/ic_launcher_foreground"/></adaptive-icon>\n`;
await fs.writeFile(path.join(adaptive, 'ic_launcher.xml'), adaptiveXml('ic_launcher'));
await fs.writeFile(path.join(adaptive, 'ic_launcher_round.xml'), adaptiveXml('ic_launcher_round'));
console.log('تم إنشاء أيقونات Android من شعار المستودع.');

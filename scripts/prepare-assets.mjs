import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const source = '1798409222716.jpg';
const publicDir = 'public';
await fs.mkdir(publicDir, { recursive: true });
try {
  await fs.access(source);
} catch {
  throw new Error('لم يتم العثور على أيقونة التطبيق 1798409222716.jpg في جذر المستودع.');
}

const image = sharp(source).rotate();
for (const size of [192, 512]) {
  await image.clone()
    .resize(size, size, { fit: 'contain', background: '#11182f' })
    .png()
    .toFile(path.join(publicDir, `icon-${size}.png`));
}
await image.clone()
  .resize(112, 112, { fit: 'contain', background: '#11182f' })
  .png()
  .toFile(path.join(publicDir, 'brand-icon.png'));

console.log('تم تجهيز أيقونات وقتي من الصورة المرفوعة.');

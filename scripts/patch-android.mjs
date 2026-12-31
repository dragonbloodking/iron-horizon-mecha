import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  if (!xml.includes('android:screenOrientation=')) {
    xml = xml.replace(
      /(<activity\b[^>]*android:name="\.MainActivity")/,
      '$1 android:screenOrientation="sensorLandscape"'
    );
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml -> sensorLandscape');
}

const resRoot = path.join('android', 'app', 'src', 'main', 'res');
const iconMap = {
  'mipmap-mdpi': 'icons/icon-192.png',
  'mipmap-hdpi': 'icons/icon-192.png',
  'mipmap-xhdpi': 'icons/icon-192.png',
  'mipmap-xxhdpi': 'icons/icon-512.png',
  'mipmap-xxxhdpi': 'icons/icon-512.png',
};
for (const [folder, src] of Object.entries(iconMap)) {
  const targetDir = path.join(resRoot, folder);
  if (fs.existsSync(targetDir) && fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(src, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(src, path.join(targetDir, 'ic_launcher_foreground.png'));
  }
}

// 统一自适应图标底色为机甲深灰，避免白底边
const bgXml = path.join(resRoot, 'values', 'ic_launcher_background.xml');
if (fs.existsSync(bgXml)) {
  let c = fs.readFileSync(bgXml, 'utf8');
  c = c.replace(/#[0-9a-fA-F]{6,8}/, '#15171a');
  fs.writeFileSync(bgXml, c, 'utf8');
}
// 若存在默认矢量 foreground XML，改用我们的 PNG 图标
const anydpi = path.join(resRoot, 'mipmap-anydpi-v26');
if (fs.existsSync(anydpi)) {
  for (const name of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const p = path.join(anydpi, name);
    if (fs.existsSync(p)) {
      fs.writeFileSync(
        p,
        `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`,
        'utf8'
      );
    }
  }
}
console.log('Applied launcher icons and dark background');

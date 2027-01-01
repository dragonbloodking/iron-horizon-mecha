import fs from 'node:fs';
import path from 'node:path';

// 1. Patch AndroidManifest.xml -> 锁定横屏 + 硬件加速
const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  if (!xml.includes('android:screenOrientation=')) {
    xml = xml.replace(
      /(<activity\b[^>]*android:name="\.MainActivity")/,
      '$1 android:screenOrientation="sensorLandscape"'
    );
  }
  if (!xml.includes('android:hardwareAccelerated=')) {
    xml = xml.replace(
      /(<application\b)/,
      '$1 android:hardwareAccelerated="true"'
    );
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml -> sensorLandscape + hardwareAccelerated');
}

// 2. Patch styles.xml -> 允许画面延伸到挖孔屏/刘海屏两侧 (彻底消除横屏左侧黑边/空白!)
const stylesPath = path.join('android', 'app', 'src', 'main', 'res', 'values', 'styles.xml');
if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  const inject = [
    '<item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>',
    '<item name="android:windowFullscreen">true</item>',
    '<item name="android:statusBarColor">@android:color/transparent</item>',
    '<item name="android:navigationBarColor">@android:color/transparent</item>',
    '<item name="android:windowBackground">#15171a</item>',
  ];
  if (!styles.includes('windowLayoutInDisplayCutoutMode')) {
    styles = styles.replace(
      /(<style\s+name="AppTheme\.NoActionBarLaunch"[^>]*>)/,
      `$1\n        ${inject.join('\n        ')}`
    );
    styles = styles.replace(
      /(<style\s+name="AppTheme\.NoActionBar"[^>]*>)/,
      `$1\n        ${inject.join('\n        ')}`
    );
  }
  fs.writeFileSync(stylesPath, styles, 'utf8');
  console.log('Patched styles.xml -> shortEdges cutout + transparent bars');
}

// 3. Patch MainActivity.java -> 强制真·沉浸式全屏 + 延伸到摄像头挖孔区域
function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

const mainAct = findMainActivity(path.join('android', 'app', 'src', 'main', 'java'));
if (mainAct) {
  const src = fs.readFileSync(mainAct, 'utf8');
  const pkgMatch = src.match(/package\s+([^;]+);/);
  const pkg = pkgMatch ? pkgMatch[1] : 'com.ironhorizon.mecha';
  const code = `package ${pkg};

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        enableFullEdgeToEdge();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enableFullEdgeToEdge();
        }
    }

    private void enableFullEdgeToEdge() {
        Window window = getWindow();
        if (window == null) return;
        window.getDecorView().setBackgroundColor(Color.parseColor("#15171a"));
        WindowCompat.setDecorFitsSystemWindows(window, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
        // 兼容旧系统全屏标志
        View decor = window.getDecorView();
        decor.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }
}
`;
  fs.writeFileSync(mainAct, code, 'utf8');
  console.log('Patched MainActivity.java -> immersive sticky fullscreen + shortEdges cutout');
}

// 4. 复制启动图标并统一深灰底色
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

const bgXml = path.join(resRoot, 'values', 'ic_launcher_background.xml');
if (fs.existsSync(bgXml)) {
  let c = fs.readFileSync(bgXml, 'utf8');
  c = c.replace(/#[0-9a-fA-F]{6,8}/, '#15171a');
  fs.writeFileSync(bgXml, c, 'utf8');
}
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

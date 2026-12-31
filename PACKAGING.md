# 《铁骸无界》手机安装包（APK）打包指南

本项目已完整内置 **手机多点触控双摇杆 + 自动锁敌 + 横屏安全区 + 离线 PWA + Capacitor Android 打包工程**，所有图标与配置均已就绪。

---

## 方式一：云端免费一键生成 `.apk`（最推荐，电脑无需安装任何开发工具）

你的电脑目前没有安装 Node.js、JDK 和 Android SDK，用 **GitHub Actions** 可以直接利用云端服务器免费把项目编译成安卓 `.apk` 安装包：

1. 注册/登录 [GitHub](https://github.com/)，新建一个仓库（例如 `iron-horizon`）。
2. 把 `e:\游戏` 目录里的**全部文件**（注意包含隐藏文件夹 `.github`）上传/推送到这个仓库的 `main` 分支。
   - 如果用网页上传看不到 `.github`，也可以在仓库里点 **Add file → Create new file**，文件名输入 `.github/workflows/build-android.yml`，粘贴该文件内容。
3. 打开仓库顶部的 **Actions** 页面 → 找到 **Build Android APK** → 点击右侧 **Run workflow**（首次 push 到 `main` 也会自动触发）。
4. 等待约 **3–5 分钟** 出现绿色勾勾后，点进该次运行，在下方 **Artifacts** 下载 **`IronHorizon-Android-APK`**，解压即可得到 **`IronHorizon-debug.apk`**。
5. 把 `.apk` 发到安卓手机，点击安装即可游玩（首次安装系统会提示“允许安装未知来源应用”）。

> 构建流程会自动锁定 **横屏全屏（`sensorLandscape`）** 并替换桌面图标为 `icons/icon-192.png / icon-512.png`。

---

## 方式二：在自己电脑本地打包 `.apk`

如果你想在本地直接编译签名版 / 调试版 APK，先打开终端（管理员或普通 PowerShell）安装环境：

```powershell
# 1. 安装 Node.js LTS 与 OpenJDK 17
winget install OpenJS.NodeJS.LTS
winget install EclipseAdoptium.Temurin.17.JDK

# 2. 安装 Android Studio（安装时勾选 Android SDK / Platform-Tools）
winget install Google.AndroidStudio
```

安装完成后重启终端，在 `e:\游戏` 目录执行：

```powershell
npm install
npm run cap:init
```

然后用 **Android Studio** 打开生成的 `e:\游戏\android` 文件夹，等待 Gradle 同步完成后：
- 顶部菜单 **Build → Build Bundle(s) / APK(s) → Build APK(s)** 生成调试包；
- 或 **Build → Generate Signed Bundle / APK...** 生成可发布的正式签名包。

---

## 方式三：iPhone（iOS）怎么安装？

苹果系统禁止直接安装 `.apk` 或未签名安装包；想打包 `.ipa` 必须使用 **macOS + Xcode + Apple 开发者账号（$99/年）**。  
iPhone 上最简单的「近似安装」方案是：
1. 把本文件夹免费部署到 HTTPS 网址（如 Cloudflare Pages / Netlify Drop / GitHub Pages）。
2. 用 iPhone **Safari** 打开网址 → 点底部分享按钮 → **「添加到主屏幕」**，即可获得带机甲图标、全屏无地址栏、可离线运行的 App 体验。

---

## 移动端操作说明（已内置，PC 自动保持键鼠）

- **左半屏任意位置拖动**：动态悬浮移动摇杆（跟手不挑手型）
- **右下角瞄准摇杆**：拖动自由瞄准并连续开火；轻按/开启 `锁敌 ON` 时自动锁定最近敌人倾泻火力
- **技能圆键（副武 / 闪避 / 技能 / 排热）**：支持多指同时按下，热量超过 70% 时「排热」键会闪烁提示
- **电脑上想体验触控布局**：点击右上角雷达下方的 **`触控`** 按钮即可随时切换

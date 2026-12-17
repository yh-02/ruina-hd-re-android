# 废都物语 Re（Android）

本仓库是《废都物语》Android WebView 封装工程。上游项目：[`zhhky/Ruina-HD-Remaster`](https://github.com/zhhky/Ruina-HD-Remaster)。

## 下载

- [正式版下载页](https://yh-02.github.io/ruina-hd-re-android/release/)（仅显示正式版）
- [Beta 测试版下载页](https://yh-02.github.io/ruina-hd-re-android/beta/)（仅显示 Beta）

## 游戏截图

| 标题界面 | 游戏设置 | 存档界面 |
|---|---|---|
| ![标题界面](screenshots/title.png) | ![游戏设置](screenshots/settings.png) | ![存档界面](screenshots/saves.png) |

| 地图探索 | 冒险手记 | 地图细节 |
|---|---|---|
| ![地图探索](screenshots/map.png) | ![冒险手记](screenshots/diary.png) | ![地图细节](screenshots/map-detail.png) |

## 版本

- 正式版：`com.ruina.hd.re`，`1.0`
- Beta：`com.ruina.hd.re.beta`，`1.0-beta`
- 更新清单：`version.json`（正式版）、`version-beta.json`（Beta）
- 完整 APK 由各下载页链接到对应的 [GitHub Release](https://github.com/yh-02/ruina-hd-re-android/releases)；APK 包含运行素材，源码仓库不包含素材目录。

## 构建

需要 JDK 21、Android SDK 28 和 Gradle 8.10.2。将授权的签名材料放在仓库外 `/workspace/signing/`：

- `release.keystore`
- `debug.keystore`
- `keystore.properties`

签名材料不会提交。设置好 Android SDK 后执行：

```sh
./gradlew assembleRelease assembleBeta
```

没有签名材料时可编译，但需自行完成 APK 发布构建。

## 许可证与素材

代码按 GPL-3.0-or-later 发布，见 [LICENSE](LICENSE)。

# 废都物语 Re（Android）

本仓库是《废都物语》Android WebView 封装工程。上游项目：[`zhhky/Ruina-HD-Remaster`](https://github.com/zhhky/Ruina-HD-Remaster)。

## 下载

- [正式版下载页](https://yh-02.github.io/ruina-hd-re-android/release/)（仅显示正式版）
- [Beta 测试版下载页](https://yh-02.github.io/ruina-hd-re-android/beta/)（仅显示 Beta）

## 游戏截图

### 界面与操作

| 截图 01 | 截图 02 | 截图 03 | 截图 04 |
|---|---|---|---|
| ![游戏截图 01](screenshots/screen-01.jpg) | ![游戏截图 02](screenshots/screen-02.jpg) | ![游戏截图 03](screenshots/screen-03.jpg) | ![游戏截图 04](screenshots/screen-04.jpg) |

### 设置与菜单

| 截图 05 | 截图 06 | 截图 07 | 截图 08 |
|---|---|---|---|
| ![游戏截图 05](screenshots/screen-05.jpg) | ![游戏截图 06](screenshots/screen-06.jpg) | ![游戏截图 07](screenshots/screen-07.jpg) | ![游戏截图 08](screenshots/screen-08.jpg) |

### 冒险画面

| 截图 09 | 截图 10 | 截图 11 |
|---|---|---|
| ![游戏截图 09](screenshots/screen-09.jpg) | ![游戏截图 10](screenshots/screen-10.jpg) | ![游戏截图 11](screenshots/screen-11.jpg) |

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

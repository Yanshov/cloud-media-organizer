# 云影搜索 0.1.2

Android 8.0 及以上，请把 Android System WebView 更新至较新版本。首次打开在设置中填写自己的 TMDB API Key 或 Read Access Token。片名与年份用于查找作品，选季后可查整季或单集，勾选多集可批量换候选。资源由 Torrentio 返回，可复制候选链接。未接入网盘和字幕。

## 构建

使用 JDK 17、Android SDK Platform 35、Build Tools 34.0.0 和 Node.js 20+。设置 JAVA_HOME 和 ANDROID_HOME，在仓库根目录执行 npm ci，然后进入 android 运行 ./gradlew assembleDebug（Windows 用 gradlew.bat）。测试包位于 build/outputs/apk/debug。请勿提交本地密钥或签名文件。

界面使用 Kotlin 和 Jetpack Compose，参考并改编了 [MovieLove](https://github.com/jikuaiLee/MovieLove/tree/9a3d29b88c3ed64bc2b3569baf7042033e28e04b) 的搜索列表和横向卡片。[MIT 许可](src/main/assets/MovieLove-LICENSE.txt) 随包分发。
构建时 scripts/build-android.cjs 从桌面源码提取搜索和季集匹配规则。WebView 只执行本地规则，网络请求由原生端发送。TMDB 密钥通过 Android Keystore 加密保存，搜索记录单独保存在应用私有目录。

This product uses the TMDB API but is not endorsed or certified by TMDB.

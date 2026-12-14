# 云影搜索 0.2.0

Android 8.0 及以上，请把 Android System WebView 更新至较新版本。首次打开在设置中填写自己的 TMDB API Key 或 Read Access Token。片名与年份用于查找作品，选季后可查整季或单集，勾选多集可批量换候选。资源由 Torrentio 返回，可复制候选链接。
## 光鸭入库

- 手机直接操作。打开「光鸭云盘」在官网登录，可浏览网盘。电影、单集和多选资源点入库，选择「复制并打开官网」，在云添加里粘贴、核对种子中的文件并确认。相同种子只复制一条，单次最多 50 条。这个入口不会自动补字幕。网页登录与系统浏览器分开，外部验证返回后可能需要重新登录。
- 网页自动化。电脑安装 2.0.33 或更新的脚本，登录光鸭、配置 TMDB，打开目标目录。在同一可信 Wi-Fi 下，手机「入库任务」生成配对码，在电脑脚本「手机联动」粘贴并允许访问手机局域网地址。配对码仅供本人设备使用，不要分享。网页保持打开，手机保持前台。断开配对不会取消已接收的任务，连接中断请先到网页核对，避免重复提交。
- 选择「确认自动入库」后，网页复核作品、季集、资源哈希和文件名，使用桌面队列落盘、补字幕并整理。只在已有同名目标且能核对来源时回收本次重复导入的文件。失败和待确认项请查看网页入库任务及日志。每批最多 100 项，手机只显示当前批次，关闭应用后不保留。
- 字幕语言和来源开关可在手机设置。射手网、OpenSubtitles 和大模型的凭据与模型配置留在电脑网页。联动使用临时 AES-GCM 密钥，应用不转发光鸭登录凭据。断开请点「断开联动」，再次联动要生成新配对码。


## 构建

使用 JDK 17、Android SDK Platform 35、Build Tools 34.0.0 和 Node.js 20+。设置 JAVA_HOME 和 ANDROID_HOME，在仓库根目录执行 npm ci，然后进入 android 运行 ./gradlew assembleDebug（Windows 用 gradlew.bat）。测试包位于 build/outputs/apk/debug。请勿提交本地密钥或签名文件。

界面使用 Kotlin 和 Jetpack Compose，参考并改编了 [MovieLove](https://github.com/jikuaiLee/MovieLove/tree/9a3d29b88c3ed64bc2b3569baf7042033e28e04b) 的搜索列表和横向卡片。[MIT 许可](src/main/assets/MovieLove-LICENSE.txt) 随包分发。
构建时 scripts/build-android.cjs 从桌面源码提取搜索和季集匹配规则。WebView 只执行本地规则，网络请求由原生端发送。TMDB 密钥通过 Android Keystore 加密保存，搜索记录单独保存在应用私有目录。

This product uses the TMDB API but is not endorsed or certified by TMDB.

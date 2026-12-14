# 云影搜索 0.3.0 · 安卓测试版

需要 Android 8.0 或更新版本，以及较新的 Android System WebView。首次打开先填写个人 TMDB 密钥。清空搜索框可返回热门，下拉刷新会重新请求数据。底部日志只保留本次运行的最近 300 条记录，可复制或清空。

## 光鸭云盘

云盘页直接显示原生文件列表，支持下拉刷新、切换目录、加载更多和改名。已移除网页入口、电脑配对和局域网监听。

- 短信登录为实验功能。需要有权用于光鸭短信登录的客户端 ID 和本人的大陆手机号。参考 [OpenList 的光鸭驱动](https://doc.oplist.org/guide/drivers/guangyapan)。平台若要求额外验证或拒绝客户端，请停止重试，使用官方渠道。登录授权失效后需断开并重新登录。
- 开发者连接使用个人的 [光鸭开发者凭据](https://github.com/guangyapan/agent-skills/blob/main/skills/guangyapan-token-transfer/references/authentication.md)。此模式仅支持浏览和改名，无法提交云添加。凭据由本机 Android Keystore 加密保存，断开连接可清除。
- 短信登录并成功读取目录后，进入要保存的文件夹，切回搜索，核对显示的目标路径。点入库立即向此目录提交，批量默认使用所有已有候选，勾选后只提交所选集。未连接时可复制或分享链接。
- 提交后保持应用运行。任务页保留本批状态，最多轮询约五分钟。提交结果不明确时请到光鸭核对，避免重复提交。安卓端尚未接入自动字幕补齐、AI 识别、归档和冲突回收，桌面版保留这些能力。

## 构建

使用 JDK 17、Android SDK Platform 35、Build Tools 34.0.0 和 Node.js 20+。设置 JAVA_HOME 和 ANDROID_HOME，在仓库根目录执行 npm ci，然后进入 android 运行 ./gradlew assembleDebug（Windows 用 gradlew.bat）。测试包位于 build/outputs/apk/debug。请勿提交本地密钥或签名文件。

界面使用 Kotlin 和 Jetpack Compose，参考并改编了 [MovieLove](https://github.com/jikuaiLee/MovieLove/tree/9a3d29b88c3ed64bc2b3569baf7042033e28e04b) 的搜索列表和横向卡片。[MIT 许可](src/main/assets/MovieLove-LICENSE.txt) 随包分发。
构建时 scripts/build-android.cjs 从桌面源码提取搜索和季集匹配规则。WebView 只执行本地规则，网络请求由原生端发送。TMDB 密钥通过 Android Keystore 加密保存，搜索记录单独保存在应用私有目录。

This product uses the TMDB API but is not endorsed or certified by TMDB.

# 云影搜索 0.3.1 · 安卓测试版

需要 Android 8.0 或更新版本，以及较新的 Android System WebView。首次打开先填写个人 TMDB 密钥。清空搜索框可返回热门，下拉刷新会重新请求数据。底部日志只保留本次运行的最近 300 条记录，可复制或清空。

## 光鸭云盘

云盘页直接显示原生文件列表，支持下拉刷新、切换目录、加载更多和改名。已移除网页入口、电脑配对和局域网监听。

- 短信登录为实验功能，当前安装包未预置获授权的登录应用 ID。首次在「云盘 → 登录应用设置」配置光鸭为本应用分配且允许短信登录的客户端 ID，之后只需输入手机号和短信验证码。参考 [OpenList 的光鸭驱动](https://doc.oplist.org/guide/drivers/guangyapan)。未配置时无法发码，可继续搜索、复制或分享资源。
- 已删除个人开发者连接，更新后首次打开会清除旧版保存的个人开发者凭据。请勿填写个人 TOKEN 管理页面的 ID 或密钥。短信登录授权在本机加密保存，失效后需断开并重新登录。
- 发送短信前先初始化验证。如需额外人机验证，请使用光鸭官方渠道。HTTP 错误会标出失败步骤和状态码。
- 短信登录并成功读取目录后，进入要保存的文件夹，切回搜索，核对显示的目标路径。点入库立即向此目录提交，批量默认使用所有已有候选，勾选后只提交所选集。未连接时可复制或分享链接。
- 提交后保持应用运行。任务页保留本批状态，最多轮询约五分钟。提交结果不明确时请到光鸭核对，避免重复提交。安卓端尚未接入自动字幕补齐、AI 识别、归档和冲突回收，桌面版保留这些能力。

## 构建

使用 JDK 17、Android SDK Platform 35、Build Tools 34.0.0 和 Node.js 20+。设置 JAVA_HOME 和 ANDROID_HOME，在仓库根目录执行 npm ci，然后进入 android 运行 ./gradlew assembleDebug（Windows 用 gradlew.bat）。测试包位于 build/outputs/apk/debug。请勿提交本地密钥或签名文件。

界面使用 Kotlin 和 Jetpack Compose，参考并改编了 [MovieLove](https://github.com/jikuaiLee/MovieLove/tree/9a3d29b88c3ed64bc2b3569baf7042033e28e04b) 的搜索列表和横向卡片。[MIT 许可](src/main/assets/MovieLove-LICENSE.txt) 随包分发。
构建时 scripts/build-android.cjs 从桌面源码提取搜索和季集匹配规则。WebView 只执行本地规则，网络请求由原生端发送。TMDB 密钥通过 Android Keystore 加密保存，搜索记录单独保存在应用私有目录。

This product uses the TMDB API but is not endorsed or certified by TMDB.

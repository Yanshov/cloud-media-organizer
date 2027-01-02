# 手机桌面版网页适配

## 参考项目

- [Floating UI 的可视区域计算](https://github.com/floating-ui/floating-ui/blob/master/packages/dom/src/utils/getViewportRect.ts)采用可视区域尺寸和偏移处理浮动元素。
- [Vaul 的输入框处理](https://github.com/emilkowalski/vaul/blob/main/src/index.tsx)监听可视区域变化，处理软键盘导致的可用高度变化。
- [shadcn/ui 的响应式对话框](https://ui.shadcn.com/docs/components/radix/drawer)按可用宽度切换桌面与移动布局。
- [MDN VisualViewport 文档](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)说明布局视口、可视区域和页面缩放的区别。

本项目保持原生 JavaScript 和 Shadow DOM，借鉴上述布局原则。没有引入这些项目作为运行时依赖。

## 实现范围

- 手机 UA、iPad 桌面 UA 以及窄屏窗口可以启动。
- 手机页面自动缩小时，为脚本窗口和入口按钮补偿缩放。保留用户主动放大的能力。
- 使用可视区域的宽高和偏移处理键盘、地址栏与缩放变化，同一帧合并更新。当 Android 键盘同时缩小布局视口时，改用缩小后的布局高度，避免面板底部悬空。
- 键盘变化和切换输入框时，仅滚动面板内部允许滚动的内容区域。外框和布局容器使用 `overflow: clip`，避免 `scrollIntoView` 连带滚动外壳或网盘页面。
- 手机窗口自动铺满可用空间，暂时停用桌面尺寸和拖动固定功能，保留原设置。
- 窄屏下三种工作区分类和设置分类横向排列，工具按钮换行，输入字号至少 16px。
- 长剧集列表的虚拟滚动换算到元素内部坐标，移动端行高至少 44px。

## 验证

`npm run test:mobile` 使用 Playwright 执行本地浏览器布局回归。Windows 默认使用已安装的 Edge，其他系统使用 Playwright Chromium。可通过 `CMO_BROWSER_EXECUTABLE` 指定浏览器程序。

覆盖 320px 和 390px 竖屏、844px 横屏、手机浏览器原生 980px 布局视口、可视区域变化及布局视口同步缩小的键盘场景，以及普通桌面窗口。检查范围包括影视整理、字幕编辑布局、设置输入、资源搜索、日志和浏览器异常。字幕数据为本地布局样例，测试不会调用网盘服务或替换文件。

键盘回归覆盖普通手机与桌面缩放页面，分别在字幕输入、设置输入和搜索框中反复缩小、平移、恢复可视区域。检查输入框可见、外壳不滚动、宿主页滚动位置保留，以及上下边距一致。该测试能捕获 v3.0.34 的跨层级 `scrollIntoView` 调用。

这些测试属于 Chromium 浏览器仿真。实体 Android、iOS Safari、输入法和各油猴扩展的完整链路仍需真机验证。

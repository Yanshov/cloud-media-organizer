package io.github.yanshov.search

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.webkit.*
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog

private const val home = "https://www.guangyapan.com/#/home/all"

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun DrivePage(m: SearchModel) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var note by remember { mutableStateOf("") }
    var host by remember { mutableStateOf("www.guangyapan.com") }
    val browser = remember {
        WebView(context).apply {
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                setSupportZoom(true)
                builtInZoomControls = true
                displayZoomControls = false
                useWideViewPort = true
                loadWithOverviewMode = true
                userAgentString = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (!request.isForMainFrame) return false
                    val url = request.url
                    val site = url.host.orEmpty()
                    if (url.scheme == "https" && (site == "guangyapan.com" || site.endsWith(".guangyapan.com"))) return false
                    note = "请在系统浏览器完成外部登录或验证"
                    return true
                }

                override fun onPageFinished(view: WebView, url: String) {
                    host = Uri.parse(url).host.orEmpty()
                    CookieManager.getInstance().flush()
                }
                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (request.isForMainFrame) note = "网页加载失败，请重新打开或使用系统浏览器"
                }
            }
            loadUrl(home)
        }
    }
    DisposableEffect(browser) { onDispose { browser.stopLoading(); browser.destroy() } }
    if (!m.driveOpen) return
    BackHandler { if (browser.canGoBack()) browser.goBack() else m.driveOpen = false }
    Row(verticalAlignment = Alignment.CenterVertically) {
        TextButton({ if (browser.canGoBack()) browser.goBack() else browser.reload() }) { Text(if (browser.canGoBack()) "返回" else "刷新") }
        Text(host, Modifier.weight(1f), style = MaterialTheme.typography.labelMedium)
        TextButton({ browser.loadUrl(home); note = "" }) { Text("文件") }
        TextButton({
            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(home))) }
                .onFailure { note = "找不到浏览器" }
        }) { Text("外部打开") }
    }
    if (m.links.isNotEmpty()) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 12.dp)) {
            Text("请在官网「云添加」粘贴并确认", Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
            TextButton({ clipboard.setText(AnnotatedString(m.links.joinToString("\n"))); note = "链接已复制，尚未提交" }) {
                Text("复制 ${m.links.size} 条")
            }
            TextButton({ m.links = emptyList(); note = "" }) { Text("收起") }
        }
    }
    if (note.isNotEmpty()) Text(note, Modifier.padding(12.dp))
    AndroidView(factory = { browser }, modifier = Modifier.fillMaxSize())
}

@Composable
fun ImportDialog(m: SearchModel) {
    val rows = m.pending
    val links = rows.mapNotNull { it.current?.text("magnet") }.distinctBy { it.substringBefore('&') }
    val close = { m.pending = emptyList<Episode>() }
    val clipboard = LocalClipboardManager.current
    Dialog(onDismissRequest = close) {
        Surface(shape = MaterialTheme.shapes.extraLarge) {
            Column(Modifier.padding(20.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("入库光鸭", style = MaterialTheme.typography.titleLarge)
                Text("${m.detail?.text("title")}  ·  已选 ${rows.size} 项")
                Text("官网模式需要粘贴后确认。相同种子已合并，请在官网核对文件和目录。")
                Button({
                    m.links = links
                    clipboard.setText(AnnotatedString(links.joinToString("\n")))
                    close()
                    m.driveOpen = true
                }, Modifier.fillMaxWidth(), enabled = links.size in 1..50) { Text("复制 ${links.size} 条并打开官网") }
                if (links.size > 50) Text("官网模式请分批选择，每次最多 50 条")
                LinkedImport(m, close)
                TextButton(close) { Text("取消") }
            }
        }
    }
}

@Composable
fun DriveSettings(m: SearchModel, close: () -> Unit) {
    HorizontalDivider()
    Text("光鸭云盘", style = MaterialTheme.typography.titleMedium)
    Text("在官网直接登录或退出。浏览器独立管理登录，应用不读取密码。", style = MaterialTheme.typography.bodySmall)
    OutlinedButton({ close(); m.driveOpen = true }) { Text("打开光鸭官网") }
    LinkSettings(m)
    HorizontalDivider()
    TextButton({ m.setHistory(emptyList()); m.clearCache() }) { Text("清理搜索历史和查询缓存") }
}

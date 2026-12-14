package io.github.yanshov.search

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog

@Composable
fun LinkedImport(m: SearchModel, close: () -> Unit) {
    val link = m.link
    HorizontalDivider()
    Text("自动入库", style = MaterialTheme.typography.titleMedium)
    if (link.folder.isEmpty() || link.busy) {
        Text(link.state.ifEmpty { "需先在设置中配对电脑版脚本" })
        TextButton({ close(); m.tasks = true }) { Text("查看联动与任务") }
        return
    }
    var name by remember { mutableStateOf("") }
    Text("网页目录 · ${link.folder}\n落盘后检查字幕、补齐并归档。同名冲突沿用桌面回收规则。", style = MaterialTheme.typography.bodySmall)
    OutlinedTextField(name, { name = it.take(255) }, singleLine = true, label = { Text("入库名称（可选）") })
    Button({
        link.queue(m, name)
        close()
        m.tasks = true
    }, Modifier.fillMaxWidth(), enabled = m.pending.size in 1..100) { Text("确认自动入库 · ${m.pending.size} 项") }
    if (m.pending.size > 100) Text("每批最多 100 项，请分批选择")
}

@Composable
fun LinkSettings(m: SearchModel) {
    val link = m.link
    val clipboard = LocalClipboardManager.current
    Text("网页联动", style = MaterialTheme.typography.titleMedium)
    Text("同一 Wi-Fi 下，在电脑打开光鸭目标目录，点新版脚本「手机联动」输入配对码。请只在自己的设备间传递，保持本页应用和网页运行。", style = MaterialTheme.typography.bodySmall)
    if (link.state.isNotEmpty()) Text(link.state)
    if (link.services.isNotEmpty()) Text(link.services, style = MaterialTheme.typography.bodySmall)
    if (link.code.isNotEmpty()) {
        Text(link.code)
        TextButton({ clipboard.setText(AnnotatedString(link.code)) }) { Text("复制配对码") }
    }
    OutlinedButton({ if (link.running) link.stop() else link.start() }) {
        Text(if (link.running) "断开联动" else "生成配对码")
    }
    Text("自动补字幕", style = MaterialTheme.typography.titleMedium)
    Text("各服务密钥及模型在网页设置，仅使用网页已开启的来源。以下选择立即保存，下一批生效。", style = MaterialTheme.typography.bodySmall)
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for ((id, label) in listOf("" to "跟随网页", "zh-cn,zh-tw,zh" to "中文", "zh-cn" to "简体", "zh-tw" to "繁体", "en" to "英文")) {
            FilterChip(m.options.optString("language") == id, { m.option("language", id) }, { Text(label) })
        }
    }
    for ((id, label) in listOf("thunder" to "迅雷", "assrt" to "射手网", "open" to "OpenSubtitles", "ai" to "大模型核对字幕")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f))
            Switch(m.options.optBoolean(id, true), { m.option(id, it) })
        }
    }
}

@Composable
fun TasksDialog(m: SearchModel) {
    val link = m.link
    val close = { m.tasks = false }
    Dialog(onDismissRequest = close) {
        Surface(shape = MaterialTheme.shapes.extraLarge) {
            Column(Modifier.padding(20.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("入库任务", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                    TextButton(close) { Text("关闭") }
                }
                if (link.title.isNotEmpty()) Text(link.title)
                for ((n, label) in link.results.toSortedMap()) Text((if (n == 0) "" else "E$n  ") + label)
                HorizontalDivider()
                LinkSettings(m)
            }
        }
    }
}

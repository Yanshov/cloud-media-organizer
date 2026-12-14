package io.github.yanshov.search

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import java.time.LocalTime
import java.time.format.DateTimeFormatter

class ActivityLog {
    val entries = mutableStateListOf<String>()
    var open by mutableStateOf(false)
    private val clock = DateTimeFormatter.ofPattern("HH:mm:ss")
    fun record(event: String) {
        entries.add(0, LocalTime.now().format(clock) + "  " + event)
        if (entries.size > 300) entries.removeAt(entries.lastIndex)
    }
}

@Composable
fun LogDialog(log: ActivityLog) {
    val clipboard = LocalClipboardManager.current
    val close = { log.open = false }
    AlertDialog(onDismissRequest = close, title = { Text("运行日志") }, text = {
        Column {
            Row {
                TextButton({ clipboard.setText(AnnotatedString(log.entries.reversed().joinToString("\n"))) },
                    enabled = log.entries.isNotEmpty()) { Text("复制日志") }
                TextButton({ log.entries.clear() }) { Text("清空日志") }
            }
            LazyColumn(Modifier.heightIn(max = 420.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (log.entries.isEmpty()) item { Text("暂无记录") }
                items(log.entries) { Text(it, style = MaterialTheme.typography.bodySmall) }
            }
        }
    }, confirmButton = { TextButton(close) { Text("关闭") } })
}

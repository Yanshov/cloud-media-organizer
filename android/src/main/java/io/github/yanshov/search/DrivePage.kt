package io.github.yanshov.search

import android.content.Intent
import android.text.format.Formatter
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

@Composable
private fun DriveLogin(drive: DriveModel) {
    var sms by remember { mutableStateOf(true) }
    var digits by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    val phone = "+86 " + digits
    var client by remember { mutableStateOf("") }
    var secret by remember { mutableStateOf("") }
    val focus = LocalFocusManager.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(22.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text("连接光鸭云盘", style = MaterialTheme.typography.headlineSmall)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(sms, { sms = true; drive.error = ""; client = ""; secret = "" }, { Text("短信登录") }, enabled = !drive.busy)
            FilterChip(!sms, { sms = false; drive.error = ""; client = ""; code = "" }, { Text("开发者连接") }, enabled = !drive.busy)
        }
        Text(if (sms) "需要光鸭允许短信登录的客户端 ID。登录后，点入库直接提交到当前目录。"
            else "在光鸭网页版「账号设置 → TOKEN 管理 → 成为开发者」获取本人的开发者凭据。需会员权限，仅浏览和改名。")
        OutlinedTextField(client, { client = it.trim() }, Modifier.fillMaxWidth(),
            label = { Text(if (sms) "客户端 ID · client_id" else "开发者 ID · client_id") }, singleLine = true, enabled = !drive.busy)
        if (sms) {
            OutlinedTextField(digits, { digits = it.filter(Char::isDigit).take(11); code = "" },
                Modifier.fillMaxWidth(), prefix = { Text("+86 ") }, label = { Text("手机号") },
                singleLine = true, enabled = !drive.busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
            OutlinedTextField(code, { code = it.filter(Char::isDigit).take(8) }, Modifier.fillMaxWidth(),
                label = { Text("短信验证码") }, enabled = !drive.busy, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                trailingIcon = {
                    TextButton({ drive.send(client, phone) },
                        enabled = client.isNotBlank() && digits.length == 11 && !drive.busy && drive.seconds == 0) {
                        Text(if (drive.seconds > 0) "${drive.seconds} 秒" else "发送验证码")
                    }
                })
            Button({ focus.clearFocus(); drive.login(client, phone, code) }, Modifier.fillMaxWidth(),
                enabled = !drive.busy && code.length >= 4 && drive.sentTo == client + ":" + phone) { Text("登录") }
            Text("验证码仅用于本次登录，登录授权在本机加密保存。若要求额外验证，请使用光鸭官方渠道。", style = MaterialTheme.typography.bodySmall)
        } else {
        OutlinedTextField(secret, { secret = it.trim() }, Modifier.fillMaxWidth(),
            label = { Text("开发者密钥 · client_secret") }, singleLine = true, enabled = !drive.busy,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
        Text("凭据仅在本机用于连接你的云盘，验证成功后加密保存。请勿填写接收端 TOKEN 或账号密码。",
            style = MaterialTheme.typography.bodySmall)
        Button({ focus.clearFocus(); drive.connect(client, secret) }, Modifier.fillMaxWidth(),
            enabled = !drive.busy && client.isNotBlank() && secret.isNotBlank()) {
            Text(if (drive.busy) "正在读取根目录…" else "连接并查看文件")
        }
        }
        if (drive.error.isNotEmpty()) Text(drive.error)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DrivePage(drive: DriveModel) {
    if (!drive.connected) { DriveLogin(drive); return }
    var editing by remember { mutableStateOf<DriveFile?>(null) }
    var disconnect by remember { mutableStateOf(false) }
    val path = drive.path
    val context = LocalContext.current
    BackHandler(path.isNotEmpty()) { if (!drive.busy) drive.load(path.dropLast(1)) }
    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("光鸭云盘", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
        TextButton({ drive.load() }, enabled = !drive.busy) { Text("刷新") }
        TextButton({ disconnect = true }, enabled = !drive.busy && !drive.queue.running) { Text("断开") }
    }
    if (drive.loaded) Text(if (drive.direct) "云添加目标 · 当前目录" else "开发者模式 · 浏览与改名", Modifier.padding(horizontal = 12.dp), style = MaterialTheme.typography.bodySmall)
    val crumbs = rememberScrollState()
    LaunchedEffect(path) { crumbs.scrollTo(crumbs.maxValue) }
    Row(Modifier.horizontalScroll(crumbs), verticalAlignment = Alignment.CenterVertically) {
        TextButton({ drive.load(emptyList()) }, enabled = !drive.busy) { Text("全部文件") }
        path.forEachIndexed { index, folder ->
            Text("›")
            TextButton({ drive.load(path.take(index+1)) }, enabled = !drive.busy) { Text(folder.name) }
        }
    }
    HorizontalDivider()
    if (drive.error.isNotEmpty()) Text(drive.error, Modifier.padding(12.dp))
    PullToRefreshBox(drive.busy, { drive.load() }, Modifier.fillMaxSize()) {
        key(path.lastOrNull()?.id) {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (!drive.busy && drive.loaded && drive.rows.isEmpty()) item {
                    Text("此目录为空", Modifier.padding(24.dp))
                }
                items(drive.rows, key = { it.id }) { file ->
                    MediaCard {
                    Row(Modifier.fillMaxWidth().clickable(enabled = !drive.busy && file.folder) {
                        drive.load(path + file)
                    }, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(file.name, maxLines = 3, overflow = TextOverflow.Ellipsis)
                            BadgeText(when {
                                file.folder -> "文件夹  ›"
                                file.size >= 0 -> Formatter.formatShortFileSize(context, file.size)
                                else -> "文件"
                            })
                        }
                        Button({ editing = file }, enabled = !drive.busy) { Text("改名") }
                    }
                    }
                }
                if (drive.more) item {
                    TextButton({ drive.load(append = true) }, Modifier.fillMaxWidth(), enabled = !drive.busy) {
                        Text("加载更多")
                    }
                }
            }
        }
    }
    if (disconnect) AlertDialog(onDismissRequest = { disconnect = false },
        title = { Text("断开光鸭云盘？") }, text = { Text("将清除本机保存的光鸭凭据，云盘文件不受影响。") },
        confirmButton = { TextButton({ disconnect = false; drive.forget() }) { Text("断开") } },
        dismissButton = { TextButton({ disconnect = false }) { Text("取消") } })
    editing?.let { file ->
        var name by remember(file.id) { mutableStateOf(file.name) }
        val valid = name.isNotBlank() && name != file.name && name.length <= 255 &&
            name.none { it == '/' || it == '\\' || it.isISOControl() }
        AlertDialog(onDismissRequest = { editing = null }, title = { Text("重命名") },
            text = { OutlinedTextField(name, { name = it }, label = { Text("新名称") }, singleLine = true) },
            confirmButton = { TextButton({ editing = null; drive.rename(file, name) }, enabled = valid) { Text("保存") } },
            dismissButton = { TextButton({ editing = null }) { Text("取消") } })
    }
}

@Composable
fun ImportDialog(m: SearchModel) {
    val links = m.pending.mapNotNull { it.current?.text("magnet") }.distinctBy { it.substringBefore('&') }
    val close = { m.pending = emptyList<Episode>() }
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    val content = links.joinToString("\n")
    AlertDialog(onDismissRequest = close, title = { Text("云添加 · ${links.size} 条链接") },
        text = { Text("短信登录后可以直接入库。相同种子已合并。请在光鸭的云添加中核对目录和要保存的文件。") },
        confirmButton = { Button({
            clipboard.setText(AnnotatedString(content))
            close()
        }) { Text("复制链接") } },
        dismissButton = { TextButton({
            val intent = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, content)
            context.startActivity(Intent.createChooser(intent, "分享链接"))
            close()
        }) { Text("分享") } })
}

@Composable
fun QueueDialog(queue: CloudQueue) {
    val dismiss = { queue.visible = false }
    AlertDialog(onDismissRequest = dismiss, title = { Text("入库任务") }, text = {
        Column {
            Text(queue.destination.ifBlank { "在光鸭云盘短信登录后，选择目录并从搜索结果直接入库。" })
            if (queue.running) Text("请保持应用运行，关闭此窗口不会中断任务。")
            LazyColumn(Modifier.heightIn(max = 420.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(queue.tasks.entries.sortedBy { it.key.substringBefore(' ').toInt() }) { (name, status) ->
                    MediaCard {
                        Text(name, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        BadgeText(status)
                    }
                }
            }
        }
    }, confirmButton = { TextButton(dismiss) { Text("关闭") } })
}

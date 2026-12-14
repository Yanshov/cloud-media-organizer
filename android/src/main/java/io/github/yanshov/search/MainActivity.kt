package io.github.yanshov.search

// Search list and poster cards adapted from jikuaiLee/MovieLove (MIT, see assets/MovieLove-LICENSE.txt).
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.*
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import org.json.JSONObject

private val night = Color(0xff090909)
private val panel = Color(0xff1b1b1b)
private val accent = Color(0xffffffff)
private val muted = Color(0xffbcbcbc)
private val searchColors = darkColorScheme(background = night, surface = panel, primary = accent,
    onPrimary = night, surfaceContainer = panel, secondaryContainer = accent, onSecondaryContainer = night,
    onBackground = accent, onSurface = accent, onSurfaceVariant = muted, outline = Color.Gray,
    outlineVariant = Color.DarkGray, surfaceVariant = panel, surfaceTint = Color.Transparent,
    surfaceContainerHigh = panel, surfaceContainerHighest = panel, surfaceContainerLow = night,
    secondary = accent, primaryContainer = Color.DarkGray, onPrimaryContainer = accent,
    error = Color(0xffdddddd), inversePrimary = night, inverseSurface = accent, inverseOnSurface = night)

class MainActivity : ComponentActivity() {
    private val model by viewModels<SearchModel>()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MaterialTheme(colorScheme = searchColors) {
                Surface(Modifier.fillMaxSize(), color = night) {
                    Column(Modifier.safeDrawingPadding().imePadding()) {
                        val m = model
                        val focus = LocalFocusManager.current
                        val list = rememberLazyListState()
                        LaunchedEffect(m.driveOpen) { focus.clearFocus() }
                        Column(Modifier.weight(1f).fillMaxWidth()) {
                            if (m.driveOpen) DrivePage(m.drive) else SearchApp(m, list)
                        }
                        if (m.log.open) LogDialog(m.log)
                        if (m.drive.queue.visible) QueueDialog(m.drive.queue)
                        HorizontalDivider()
                        Row(Modifier.fillMaxWidth().height(52.dp)) {
                            @Composable
                            fun tab(label: String, selected: Boolean, onClick: () -> Unit) {
                                TextButton(onClick, Modifier.weight(1f)) {
                                    Text(label, color = if (selected) Color.White else muted,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal)
                                }
                            }
                            tab("搜索", !m.driveOpen) { m.driveOpen = false }
                            tab("云盘", m.driveOpen) { m.driveOpen = true }
                            tab(if (m.drive.queue.running) "入库中" else "任务", m.drive.queue.visible) { m.drive.queue.visible = true }
                            tab("日志", m.log.open) { m.log.open = true }
                        }
                    }
                }
            }
        }
    }
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
private fun SearchApp(m: SearchModel, list: LazyListState) {
    var settings by remember { mutableStateOf(false) }
    if (m.pending.isNotEmpty()) ImportDialog(m)
    val detail = m.detail
    BackHandler(detail != null || m.action.isNotEmpty()) {
        if (m.action.isNotEmpty()) m.stop() else m.back()
    }
    val busy = m.action.isNotEmpty()
    var showProgress by remember(busy) { mutableStateOf(false) }
    LaunchedEffect(busy) {
        if (busy) {
            kotlinx.coroutines.delay(300)
            showProgress = true
        }
    }
    Box(Modifier.fillMaxWidth().height(54.dp)) {
        Row(Modifier.fillMaxSize().padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (detail != null) IconButton(m::back) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "返回") }
            else Icon(Icons.Default.PlayArrow, null, Modifier.size(34.dp), tint = accent)
            Text(detail?.text("title") ?: "云影搜索", Modifier.weight(1f), fontSize = 21.sp,
                fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (busy) TextButton(m::stop) { Text("停止") }
            else if (detail == null) IconButton({ settings = true }) { Icon(Icons.Default.Settings, "设置", tint = muted) }
        }
        if (showProgress && !m.refreshing) LinearProgressIndicator(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(2.dp),
            color = accent, trackColor = panel)
    }
    if (settings) KeyDialog(m) { settings = false }
    if (m.error.isNotBlank()) Text(m.error, Modifier.padding(16.dp), color = MaterialTheme.colorScheme.error)
    if (detail != null) Details(m, detail)
    else {
        LaunchedEffect(m.resetScroll) { if (m.resetScroll) { list.scrollToItem(0); m.resetScroll = false } }
        val focus = LocalFocusManager.current
        val submit = {
            focus.clearFocus()
            if (m.configured) m.search(m.query) else settings = true
        }
        OutlinedTextField(m.query, m::updateQuery, Modifier.fillMaxWidth().padding(16.dp, 8.dp),
            shape = RoundedCornerShape(24.dp), singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { submit() }),
            placeholder = { Text("片名或剧名，可加年份", color = muted) },
            leadingIcon = { Icon(Icons.Default.Search, null) },
            trailingIcon = { Row(verticalAlignment = Alignment.CenterVertically) {
                if (m.query.isNotEmpty()) IconButton({ m.updateQuery("") }) { Icon(Icons.Default.Close, "清空") }
                TextButton(submit, enabled = m.ready) { Text("搜索") }
            } })
        PullToRefreshBox(isRefreshing = m.refreshing, onRefresh = m::refreshCatalog, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (!m.configured) item {
                Column(Modifier.fillMaxWidth().background(panel, RoundedCornerShape(20.dp)).padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text("从一部作品开始", fontSize = 24.sp, fontWeight = FontWeight.Bold)
                    Text("连接 TMDB 后就能浏览本周热门、搜索电影和剧集，按季或逐集查找资源。", color = muted)
                    Button({ settings = true }) { Text("设置 TMDB 密钥") }
                }
            } else {
                if (m.recent.isNotEmpty()) item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(m.recent) { word -> SuggestionChip({ m.search(word) }, { Text(word.take(22)) }) }
                        item { TextButton({ m.setHistory(emptyList()) }) { Text("清除历史") } }
                    }
                }
                item {
                    Text(when {
                        m.action == "catalog" && !m.refreshing -> "正在查找…"
                        m.submitted.isBlank() -> "本周热门"
                        m.catalog.isEmpty() && m.error.isEmpty() -> "未找到匹配作品，试试别名或去掉年份"
                        else -> "搜索结果  ·  ${m.catalog.size}"
                    }, fontSize = 19.sp, fontWeight = FontWeight.Bold)
                }
                items(m.catalog, key = { it.text("type") + it.text("id") }) { movie ->
                    MovieCardHorizontal(movie, m.action.isEmpty()) { m.open(movie) }
                }
            }
        }
        }
    }
}

@Composable
private fun KeyDialog(m: SearchModel, dismiss: () -> Unit) {
    var input by remember { mutableStateOf("") }
    var failed by remember { mutableStateOf(false) }
    fun save(value: String) { if (m.save(value)) dismiss() else failed = true }
    AlertDialog(onDismissRequest = dismiss, title = { Text("设置 · v${BuildConfig.VERSION_NAME}") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(if (m.configured) "已保存密钥。输入新密钥可以替换。" else "填写 TMDB API Key 或 Read Access Token，仅保存在这台设备。")
            OutlinedTextField(input, { input = it }, singleLine = true, label = { Text("TMDB 密钥") },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
            if (failed) Text("密钥保存失败，请检查设备安全设置", color = MaterialTheme.colorScheme.error)
            if (m.configured) TextButton({ save("") }) { Text("移除密钥") }
            HorizontalDivider()
            TextButton({ dismiss(); m.driveOpen = true }) { Text("光鸭云盘 · 账号管理") }
            TextButton({ m.setHistory(emptyList()) }, enabled = m.recent.isNotEmpty()) { Text("清除搜索历史") }
            TextButton({ m.clearCache(); dismiss() }) { Text("清理 TMDB 查询缓存") }
            Text("This product uses the TMDB API but is not endorsed or certified by TMDB.",
                color = muted, fontSize = 12.sp)
        }
    }, confirmButton = { TextButton({ save(input) }, enabled = input.isNotBlank()) { Text("保存") } },
        dismissButton = { TextButton(dismiss) { Text("取消") } })
}

@Composable
private fun Art(path: String, modifier: Modifier) {
    Box(modifier.background(Color(0xff262626)), contentAlignment = Alignment.Center) {
        Icon(Icons.Default.PlayArrow, null, tint = muted)
        if (path.startsWith("/")) AsyncImage("https://image.tmdb.org/t/p/w780$path", null,
            Modifier.matchParentSize(), contentScale = ContentScale.Crop)
    }
}

@Composable
private fun Meta(item: JSONObject) {
    val kind = if (item.text("type") == "movie") "电影" else "剧集"
    val score = item.optDouble("rating", 0.0)
    Text(listOfNotNull(kind, item.text("year").ifBlank { null },
        if (score > 0) "★ %.1f".format(score) else null,
        if (item.optBoolean("fuzzy")) "近似匹配" else null).joinToString("   ·   "), color = accent, fontSize = 13.sp)
}

@Composable
private fun MovieCardHorizontal(movie: JSONObject, enabled: Boolean, onClick: () -> Unit) {
    Card(onClick, enabled = enabled, shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = panel)) {
        Row(Modifier.fillMaxWidth().height(144.dp)) {
            Art(movie.text("poster"), Modifier.width(96.dp).fillMaxHeight())
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(movie.text("title"), fontSize = 18.sp, fontWeight = FontWeight.Bold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                Meta(movie)
                Text(movie.text("overview").ifEmpty { "暂无简介" }, fontSize = 13.sp, color = muted,
                    lineHeight = 19.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
private fun Details(m: SearchModel, item: JSONObject) {
    val idle = m.action.isEmpty()
    val tv = item.text("type") == "tv"
    var expanded by remember(item) { mutableStateOf(true) }
    val rows = m.episodes
    val direct = m.drive.direct
    fun submit(targets: List<Episode>) {
        if (direct) m.drive.submit(targets) else m.pending = targets
    }
    val canAdd = idle && !m.drive.queue.running && !m.drive.busy
    val selected = rows.filter { it.selected }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 8.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Box(Modifier.fillMaxWidth().height(190.dp).clip(RoundedCornerShape(18.dp))) {
                Art(item.text("backdrop").ifEmpty { item.text("poster") }, Modifier.fillMaxSize())
                Column(Modifier.fillMaxWidth().align(Alignment.BottomStart)
                    .background(Brush.verticalGradient(listOf(Color.Transparent, night))).padding(16.dp)) {
                    Spacer(Modifier.height(24.dp))
                    Text(item.text("title"), fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.Bold)
                    Meta(item)
                }
            }
            Text(item.text("genres"), color = muted, fontSize = 13.sp)
            Text(item.text("overview").ifEmpty { "暂无简介" }, Modifier.clickable(onClickLabel = if (expanded) "收起简介" else "展开简介") { expanded = !expanded }.padding(vertical = 8.dp),
                maxLines = if (expanded) Int.MAX_VALUE else 3, overflow = TextOverflow.Ellipsis, fontSize = 14.sp)
        }
        if (direct) item { Text("入库目录 · " + m.drive.location, color = muted) }
        if (tv) item {
            val seasons = item.list("seasons")
            Text(if (seasons.isEmpty()) "暂无季集资料" else "选择季", fontWeight = FontWeight.Bold)
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(seasons) { s ->
                    val n = s.getInt("number")
                    val name = if (n == 0) "特别篇" else "第 $n 季"
                    FilterChip(m.season == n, { m.choose(n) }, {
                        Text("$name · ${s.optInt("count")} 集")
                    }, enabled = idle && (n != m.season || rows.isEmpty()))
                }
            }
        }
        if (tv && rows.isNotEmpty()) item {
            val missing = rows.filter { it.current == null }
            val available = (if (selected.isEmpty()) rows else selected).filter { it.current != null }
            MediaCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("第 ${m.season} 季", fontWeight = FontWeight.Bold)
                        BadgeText("已找到 ${rows.size - missing.size} / ${rows.size} 集")
                    }
                    if (available.isEmpty()) {
                        Button({ m.find(missing) }, enabled = idle && missing.isNotEmpty()) { Text("查找整季") }
                    } else Button({ submit(available) }, enabled = canAdd) {
                        Text((if (direct) "批量入库" else "批量链接") + " (${available.size})")
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState())) {
                    TextButton({ rows.forEach { it.selected = selected.size != rows.size } }, enabled = idle) {
                        Text(if (selected.size == rows.size) "清空选择" else "全选")
                    }
                    if (available.isNotEmpty() && missing.isNotEmpty())
                        TextButton({ m.find(missing) }, enabled = idle) { Text("补查缺集") }
                    TextButton({ m.find(selected) }, enabled = idle && selected.isNotEmpty()) {
                        Text("下一候选 (${selected.size})")
                    }
                }
            }
        }
        items(rows, key = { it.number }) { row ->
            ReleaseCard(row, idle, canAdd, direct, { submit(listOf(row)) }) { m.find(listOf(row)) }
        }
    }
}

@Composable
fun MediaCard(content: @Composable ColumnScope.() -> Unit) {
    Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp), color = panel) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), content = content)
    }
}

@Composable
fun BadgeText(label: String) {
    Text(label, Modifier.padding(vertical = 5.dp)
        .background(accent.copy(alpha = 0.10f), RoundedCornerShape(8.dp)).padding(9.dp, 4.dp),
        color = accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
}

@Composable
private fun ReleaseCard(row: Episode, idle: Boolean, canAdd: Boolean, direct: Boolean,
                        add: () -> Unit, next: () -> Unit) {
    val clipboard = LocalClipboardManager.current
    val candidate = row.current
    MediaCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (row.number != 0) Checkbox(row.selected, { row.selected = it }, enabled = idle)
            val prefix = if (row.number == 0) "" else "E%02d  ".format(row.number)
            Text(prefix + row.title, Modifier.weight(1f).padding(end = 6.dp), fontWeight = FontWeight.Bold,
                maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (candidate == null) {
                Button(next, enabled = idle, contentPadding = PaddingValues(horizontal = 14.dp)) {
                    if (row.busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                    else Icon(Icons.Default.Search, null, Modifier.size(17.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (row.busy) "查找中…" else if (row.issue.isEmpty()) "查找资源" else "重新查找")
                }
            } else Button(add, enabled = canAdd) { Text(if (direct) "入库" else "云添加") }
        }
        if (candidate != null) {
            val pixels = candidate.optInt("resolution")
            BadgeText((if (pixels > 0) "${pixels}p  ·  " else "") + candidate.text("label"))
            Text(candidate.text("filename"), fontSize = 13.sp, lineHeight = 18.sp, color = muted)
        }
        if (row.issue.isNotEmpty()) Text(row.issue, color = MaterialTheme.colorScheme.error)
        if (candidate != null) Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())) {
            TextButton({ clipboard.setText(AnnotatedString(candidate.text("magnet"))) }) { Text("复制链接") }
            TextButton({ row.index--; row.issue = "" }, enabled = idle && row.index > 0) { Text("上一个") }
            TextButton(next, enabled = idle) { Text(if (row.busy) "查找中…" else "下一候选") }
        }
    }
}

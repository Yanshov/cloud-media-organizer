package io.github.yanshov.search

import android.content.SharedPreferences
import androidx.compose.runtime.*
import kotlinx.coroutines.*
import org.json.JSONArray

class DriveModel(private val prefs: SharedPreferences, private val scope: CoroutineScope, private val log: ActivityLog) {
    val queue = CloudQueue(scope, log)
    private var challenge = ""
    var sentTo by mutableStateOf("")
    var seconds by mutableIntStateOf(0)
    val direct get() = connected && loaded && api?.sms == true
    val location get() = path.joinToString(" / ") { it.name }.ifEmpty { "全部文件" }

    fun submit(rows: List<Episode>) {
        if (direct && !busy) queue.start(api!!, path, rows.mapNotNull { it.current })
    }

    fun send(id: String, phone: String) = runTask("短信请求失败，请检查网络与客户端权限") {
        if (seconds > 0) return@runTask
        sentTo = ""
        challenge = withContext(Dispatchers.IO) { DriveApi(id, "").sendCode(phone) }
        log.record("已请求短信验证")
        sentTo = id + ":" + phone
        seconds = 60
        scope.launch { while (seconds > 0) { delay(1000); seconds-- } }
    }

    fun login(id: String, phone: String, code: String) = runTask("验证失败，请检查验证码和网络") {
        if (sentTo != id + ":" + phone) throw DriveError("号码或客户端已变更，请重新获取验证码")
        val access = withContext(Dispatchers.IO) { DriveApi(id, "").signIn(phone, challenge, code) }
        challenge = ""
        sentTo = ""
        save(id, access, true)
    }

    private var api: DriveApi? = null
    private var nextPage = 0
    var path by mutableStateOf(emptyList<DriveFile>())
        private set
    var rows by mutableStateOf(emptyList<DriveFile>())
        private set
    var busy by mutableStateOf(false)
    var error by mutableStateOf("")
    var more by mutableStateOf(false)
    var connected by mutableStateOf(prefs.contains("drive"))
    var loaded by mutableStateOf(false)

    init { if (connected) load() }

    private fun runTask(fallback: String, task: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = ""
        scope.launch {
            try { task() }
            catch (e: CancellationException) { throw e }
            catch (e: DriveError) { error = e.message ?: fallback }
            catch (_: Exception) { error = fallback }
            finally { if (error.isNotEmpty()) log.record("光鸭 · $error"); busy = false }
        }
    }

    fun connect(id: String, secret: String) = runTask("连接失败，请检查网络或设备安全设置") {
        save(id, secret, false)
    }

    private suspend fun save(id: String, secret: String, sms: Boolean) {
        val candidate = DriveApi(id, secret, sms)
        val root = withContext(Dispatchers.IO) { candidate.files("", 0) }
        val saved = LocalKey.transform(JSONArray(listOf(id, secret, sms)).toString(), true)
        prefs.edit().putString("drive", saved).apply()
        api = candidate
        log.record(if (sms) "光鸭短信登录成功" else "光鸭开发者连接成功")
        connected = true
        display(root, emptyList(), 0)
    }

    fun forget() {
        if (busy || queue.running) return
        log.record("已断开光鸭")
        queue.clear()
        prefs.edit().remove("drive").apply()
        api = null
        challenge = ""
        sentTo = ""
        connected = false
        loaded = false
        rows = emptyList()
        path = emptyList()
        error = ""
        more = false
    }

    fun load(target: List<DriveFile> = path, append: Boolean = false) = runTask("读取目录失败，请检查网络后重试") {
        if (api == null) {
            val saved = JSONArray(LocalKey.transform(prefs.getString("drive", "")!!, false))
            api = DriveApi(saved.getString(0), saved.getString(1), saved.optBoolean(2))
        }
        val page = if (append) nextPage else 0
        val data = withContext(Dispatchers.IO) { api!!.files(target.lastOrNull()?.id.orEmpty(), page) }
        display(data, target, page)
    }

    private fun display(data: DrivePageData, target: List<DriveFile>, page: Int) {
        val before = if (page == 0) emptyList() else rows
        rows = (before + data.files).distinctBy { it.id }
        path = target
        loaded = true
        log.record("光鸭目录 · 已读取 ${rows.size} / ${data.total} 项")
        more = rows.size < data.total && rows.size > before.size
        nextPage = page + 1
        if (!more && rows.size < data.total) error = "目录数量已变化，请下拉刷新"
    }

    fun rename(item: DriveFile, name: String) = runTask("改名结果未确认，请下拉刷新后核对") {
        if (rows.none { it == item }) throw DriveError("文件列表已更新，请重新选择")
        if (rows.any { it.id != item.id && it.name.equals(name, true) }) throw DriveError("目录内已有同名项目")
        withContext(Dispatchers.IO) { api!!.rename(item, name) }
        log.record("光鸭改名成功")
        rows = rows.map { if (it.id == item.id) it.copy(name = name) else it }
    }
}

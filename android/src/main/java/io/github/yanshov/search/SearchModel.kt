package io.github.yanshov.search

import android.app.Application
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal object LocalKey {
    private fun secret(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val alias = "media.tmdb"
        return store.getKey(alias, null) as? SecretKey ?: KeyGenerator.getInstance("AES", "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build())
            generateKey()
        }
    }
    fun transform(value: String, encrypt: Boolean): String {
        if (value.isEmpty()) return ""
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        if (encrypt) {
            cipher.init(Cipher.ENCRYPT_MODE, secret())
            return Base64.encodeToString(cipher.iv + cipher.doFinal(value.toByteArray()), Base64.NO_WRAP)
        }
        val data = Base64.decode(value, Base64.NO_WRAP)
        cipher.init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, data, 0, 12))
        return cipher.doFinal(data, 12, data.size - 12).decodeToString()
    }
}

fun JSONObject.list(key: String): List<JSONObject> {
    val array = optJSONArray(key) ?: return emptyList()
    return List(array.length()) { array.getJSONObject(it) }
}
fun JSONObject.text(key: String) = if (isNull(key)) "" else optString(key)

data class Episode(val number: Int, val title: String) {
    var selected by mutableStateOf(false)
    var issue by mutableStateOf("")
    var busy by mutableStateOf(false)
    val history = mutableStateListOf<JSONObject>()
    var index by mutableIntStateOf(-1)
    val current get() = history.getOrNull(index)
}

class SearchModel(app: Application) : AndroidViewModel(app) {
    var resetScroll by mutableStateOf(false)
    var driveOpen by mutableStateOf(false)
    var pending by mutableStateOf(emptyList<Episode>())
    private val prefs = app.getSharedPreferences("search", 0)
    val log = ActivityLog()
    val drive = DriveModel(prefs, viewModelScope, log)
    var refreshing by mutableStateOf(false)
    fun refreshCatalog() {
        if (!configured || !ready || action.isNotEmpty()) return
        refreshing = true
        send("catalog", JSONObject().put("query", submitted).put("refresh", true))
    }
    fun clearCache() {
        stop()
        catalog = emptyList()
        log.record("已清理 TMDB 查询缓存")
        reloadCatalog()
    }
    private fun reloadCatalog() {
        if (configured && ready) send("catalog", JSONObject().put("query", submitted))
    }
    private var key = runCatching { LocalKey.transform(prefs.getString("key", "")!!, false) }.getOrDefault("")
    var configured by mutableStateOf(key.isNotBlank())
    var ready by mutableStateOf(false)
    var query by mutableStateOf("")
        private set
    var submitted by mutableStateOf("")
    var catalog by mutableStateOf(emptyList<JSONObject>())
    var detail by mutableStateOf<JSONObject?>(null)
    var season by mutableStateOf<Int?>(null)
    var episodes by mutableStateOf(emptyList<Episode>())
    var action by mutableStateOf("")
    var error by mutableStateOf("")
    var recent by mutableStateOf(JSONArray(prefs.getString("history", "[]")).let { a ->
        List(a.length()) { a.getString(it) }
    })
    private val engine = SearchEngine(app, viewModelScope, ::receive)

    init {
        viewModelScope.launch {
            delay(8500)
            if (!ready) {
                error = "搜索引擎启动失败，请更新 Android System WebView 后重启"
                log.record(error)
            }
        }
    }

    fun save(value: String): Boolean {
        val next = value.trim().replace(Regex("^Bearer\\s+", RegexOption.IGNORE_CASE), "")
        val encrypted = runCatching { LocalKey.transform(next, true) }.getOrNull() ?: return false
        prefs.edit().putString("key", encrypted).apply()
        stop()
        error = ""
        key = next
        configured = key.isNotEmpty()
        log.record(if (configured) "已更新 TMDB 设置" else "已移除 TMDB 密钥")
        catalog = emptyList()
        reloadCatalog()
        return true
    }

    fun setHistory(values: List<String>) {
        if (values.isEmpty()) log.record("已清除搜索历史")
        recent = values
        prefs.edit().putString("history", JSONArray(values).toString()).apply()
    }

    private fun send(name: String, data: JSONObject = JSONObject()) {
        error = ""
        action = name
        log.record(when (name) {
            "catalog" -> if (submitted.isBlank()) "读取本周热门" else "开始查询作品"
            "season" -> "读取第 $season 季"
            "resources" -> "查找资源 · ${data.getJSONArray("targets").length()} 项"
            else -> "读取作品详情"
        })
        engine.run(data.put("action", name), key)
    }

    fun updateQuery(value: String) {
        query = value.take(160).ifBlank { "" }
        if (query.isNotEmpty()) return
        resetScroll = true
        if (submitted.isNotEmpty() || action == "detail" || (catalog.isEmpty() && action.isEmpty())) {
            search("")
        }
    }

    fun search(title: String) {
        if (!ready || !configured) return
        if (action.isNotEmpty()) stop()
        query = title.trim()
        resetScroll = true
        submitted = query
        if (query.isNotEmpty()) setHistory((listOf(query) + recent).distinct().take(8))
        catalog = emptyList()
        reloadCatalog()
    }

    fun open(item: JSONObject) = send("detail", JSONObject().put("match", item))

    fun choose(number: Int) {
        season = number
        episodes = emptyList()
        send("season", JSONObject().put("match", detail).put("season", number))
    }

    fun find(rows: List<Episode>) {
        val targets = JSONArray()
        for (row in rows) {
            row.issue = ""
            if (row.index + 1 < row.history.size) {
                row.index++
                continue
            }
            row.busy = true
            targets.put(JSONObject().put("number", row.number)
                .put("seen", JSONArray(row.history.map { it.getString("hash") })))
        }
        if (targets.length() > 0) send("resources", JSONObject().put("match", detail)
            .put("season", season).put("targets", targets))
    }

    private fun receive(data: JSONObject) {
        if (data.optBoolean("ready")) {
            ready = true
            error = ""
            if (configured) search("")
            return
        }
        data.optJSONObject("row")?.let { result ->
            val row = episodes.find { it.number == result.getInt("number") } ?: return
            result.optJSONObject("release")?.let {
                row.history.add(it)
                row.index = row.history.lastIndex
            }
            row.busy = false
            val label = if (row.number == 0) "电影" else "第 ${row.number} 集"
            log.record(label + " · " + result.text("issue").ifBlank { "已找到资源" })
            row.issue = result.text("issue")
            return
        }
        refreshing = false
        error = data.text("error")
        if (error.isEmpty()) when (action) {
            "catalog" -> catalog = data.list("items")
            "detail" -> {
                detail = data.getJSONObject("detail")
                episodes = if (detail?.text("type") == "movie") listOf(Episode(0,"电影资源")) else emptyList()
            }
            "season" -> episodes = data.list("items").map { Episode(it.getInt("number"), it.text("title")) }
        }
        if (error.isNotEmpty()) log.record("操作失败 · " + error.take(120))
        else if (action == "catalog") log.record("返回 ${catalog.size} 部作品")
        else if (action == "season") log.record("第 $season 季 · 共 ${episodes.size} 集")
        else if (action == "detail") log.record("作品详情已读取")
        episodes.forEach { it.busy = false }
        action = ""
    }

    fun stop() {
        refreshing = false
        engine.cancel()
        action = ""
        episodes.forEach { it.busy = false }
    }

    fun back() {
        if (action.isNotEmpty()) stop()
        error = ""
        detail = null
        season = null
        episodes = emptyList()
    }

    override fun onCleared() { engine.close() }
}

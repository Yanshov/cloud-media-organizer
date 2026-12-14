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

private object LocalKey {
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
    var links by mutableStateOf(emptyList<String>())
    val prefs = app.getSharedPreferences("search", 0)
    val link = DriveLink(viewModelScope)
    var tasks by mutableStateOf(false)
    var options by mutableStateOf(JSONObject(prefs.getString("options","{}")!!))
    fun option(id: String, value: Any) {
        options = JSONObject(options.toString()).put(id, value)
        prefs.edit().putString("options", options.toString()).apply()
    }
    fun clearCache() {
        stop()
        catalog = emptyList()
        submitted = ""
        error = "历史和查询缓存已清理"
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
            if (!ready) error = "搜索引擎启动失败，请更新 Android System WebView 后重启"
        }
    }

    fun save(value: String): Boolean {
        val next = value.trim().replace(Regex("^Bearer\\s+", RegexOption.IGNORE_CASE), "")
        val encrypted = runCatching { LocalKey.transform(next, true) }.getOrNull() ?: return false
        prefs.edit().putString("key", encrypted).apply()
        engine.cancel()
        key = next
        configured = key.isNotEmpty()
        catalog = emptyList()
        if (configured && ready) search(query)
        return true
    }

    fun setHistory(values: List<String>) {
        recent = values
        prefs.edit().putString("history", JSONArray(values).toString()).apply()
    }

    private fun send(name: String, data: JSONObject = JSONObject()) {
        error = ""
        action = name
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
        send("catalog", JSONObject().put("query", query))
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
            row.issue = result.text("issue")
            return
        }
        error = data.text("error")
        if (error.isEmpty()) when (action) {
            "catalog" -> catalog = data.list("items")
            "detail" -> {
                detail = data.getJSONObject("detail")
                episodes = if (detail?.text("type") == "movie") listOf(Episode(0,"电影资源")) else emptyList()
            }
            "season" -> episodes = data.list("items").map { Episode(it.getInt("number"), it.text("title")) }
        }
        episodes.forEach { it.busy = false }
        action = ""
    }

    fun stop() {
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

    override fun onCleared() { link.stop(); engine.close() }
}

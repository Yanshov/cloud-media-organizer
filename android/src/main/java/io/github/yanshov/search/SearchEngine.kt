package io.github.yanshov.search

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.util.Base64
import android.webkit.*
import kotlinx.coroutines.*
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONObject
import java.util.concurrent.TimeUnit

// Runs only the bundled rules. No remote pages, file access, DOM input or JS interface.
@SuppressLint("SetJavaScriptEnabled")
class SearchEngine(
    context: Context, private val scope: CoroutineScope,
    private val receive: (JSONObject) -> Unit
) {
    private val http = OkHttpClient.Builder().callTimeout(17, TimeUnit.SECONDS)
        .followRedirects(false).build()
    private val view = WebView(context)
    private var port: WebMessagePort? = null
    private var active = 0
    private var credential = ""
    private val origin = "https://rules.invalid"

    init {
        val js = Base64.encodeToString(context.assets.open("engine.js").use { it.readBytes() }, Base64.NO_WRAP)
        with(view) {
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.blockNetworkLoads = true
            settings.javaScriptEnabled = true
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
                override fun onPageFinished(view: WebView, url: String) {
                    if (url != "$origin/" || port != null) return
                    val channel = view.createWebMessageChannel()
                    port = channel[0]
                    channel[0].setWebMessageCallback(object : WebMessagePort.WebMessageCallback() {
                        override fun onMessage(p: WebMessagePort, message: WebMessage) {
                            val data = JSONObject(message.data!!)
                            if (data.optBoolean("ready")) receive(data)
                            else if (data.optInt("id") == active) {
                                if (data.has("ticket")) request(data) else receive(data)
                            }
                        }
                    })
                    view.postWebMessage(WebMessage("", arrayOf(channel[1])), Uri.parse(origin))
                }
            }
            loadDataWithBaseURL("$origin/", "<script src=\"data:text/javascript;base64,$js\"></script>",
                "text/html", "utf-8", null)
        }
    }

    fun run(command: JSONObject, key: String) {
        credential = key
        port?.postMessage(WebMessage(command.put("id", ++active).toString()))
    }

    fun cancel() {
        run(JSONObject().put("action", "cancel"), "")
        http.dispatcher.cancelAll()
    }

    private fun request(data: JSONObject) {
        val id = active
        val key = credential
        scope.launch {
            val response = JSONObject().put("ticket", data.getInt("ticket"))
            val tmdb = data.getString("service") == "tmdb"
            val service = if (tmdb) "TMDB" else "资源服务"
            try {
                val body = withContext(Dispatchers.IO) { fetch(data, tmdb, key) }
                response.put("body", body)
            } catch (e: Exception) {
                response.put("error", when (e) {
                    is IllegalStateException -> e.message
                    is org.json.JSONException -> "$service 返回数据异常"
                    else -> "$service 连接失败，请检查网络后重试"
                })
            }
            if (id == active) port?.postMessage(WebMessage(response.toString()))
        }
    }

    private fun fetch(data: JSONObject, tmdb: Boolean, key: String): JSONObject {
        val path = data.getString("path")
        val req = Request.Builder().header("Accept", "application/json")
        if (tmdb) {
            require(path.matches(Regex("/(search/multi|trending/all/week|(tv|movie)/[0-9]+(/(season/[0-9]+|external_ids|episode_groups))?|tv/episode_group/[a-fA-F0-9]{24})")))
            val url = "https://api.themoviedb.org/3$path".toHttpUrl().newBuilder()
            val params = data.optJSONObject("params") ?: JSONObject()
            url.addQueryParameter("language", params.optString("language", "zh-CN"))
            for (name in listOf("query", "include_adult", "page", "append_to_response"))
                if (params.has(name)) url.addQueryParameter(name, params.getString(name))
            if (key.matches(Regex("[a-fA-F0-9]{32}"))) url.addQueryParameter("api_key", key)
            else req.header("Authorization", "Bearer $key")
            req.url(url.build())
        } else {
            require(path.matches(Regex("(movie/tt[0-9]+|series/tt[0-9]+:[0-9]+:[0-9]+)")))
            req.url("https://torrentio.strem.fun/stream/$path.json")
        }
        http.newCall(req.build()).execute().use {
            if (tmdb && it.code == 401) error("TMDB 密钥无效，请检查设置")
            if (it.code == 429) error("请求过于频繁，请稍后再试")
            if (!it.isSuccessful) error((if (tmdb) "TMDB" else "资源服务") + " HTTP " + it.code)
            return JSONObject(it.body!!.string())
        }
    }

    fun close() {
        cancel()
        port?.close()
        view.destroy()
    }
}

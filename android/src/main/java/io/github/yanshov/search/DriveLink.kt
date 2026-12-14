package io.github.yanshov.search

import android.os.SystemClock
import android.util.Base64
import androidx.compose.runtime.*
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.net.*
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

// One temporary, user-enabled Wi-Fi pairing. Keys and requests never go to a remote relay.
class DriveLink(private val scope: CoroutineScope) {
    var code by mutableStateOf("")
    var state by mutableStateOf("")
    var folder by mutableStateOf("")
    var services by mutableStateOf("")
    var running by mutableStateOf(false)
    var busy by mutableStateOf(false)
    val results = mutableStateMapOf<Int, String>()
    var title by mutableStateOf("")
    private var worker: Job? = null
    @Volatile private var listener: ServerSocket? = null
    private var job: JSONObject? = null
    private var acknowledged = false
    private var last = 0L
    private var lastSeq = 0L
    private var peer = ""

    fun queue(m: SearchModel, name: String) {
        if (busy || folder.isEmpty() || SystemClock.elapsedRealtime() - last > 30000) {
            state = "未连接，请检查网页"; return
        }
        val detail = m.detail ?: return
        val targets = JSONArray()
        results.clear()
        for (row in m.pending) {
            val candidate = row.current ?: continue
            targets.put(JSONObject().put("number", row.number).put("hash", candidate.text("hash"))
                .put("filename", candidate.text("filename")))
            results[row.number] = "等待网页接收"
        }
        if (targets.length() !in 1..100) return
        title = detail.text("title")
        job = JSONObject().put("id", UUID.randomUUID().toString()).put("workId", detail.getInt("id"))
            .put("type", detail.text("type")).put("season", m.season).put("name", name.trim())
            .put("folder", folder).put("targets", targets).put("options", m.options)
        busy = true
        acknowledged = false
    }

    fun stop() {
        worker?.cancel()
        listener?.close()
        if (busy) state = "已断开，已接收的任务可能仍在执行，请在网页核对"
        else state = ""
        code = ""; folder = ""; services = ""; running = false; busy = false; job = null
    }

    fun start() {
        if (running) return
        running = true
        lastSeq = 0
        peer = ""
        state = "正在启动…"
        worker = scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    val ip = NetworkInterface.getNetworkInterfaces().toList()
                        .filter { it.isUp && !it.isLoopback && !it.isPointToPoint }
                        .sortedByDescending { it.name.startsWith("wlan") }
                        .flatMap { it.inetAddresses.toList() }
                        .first { it is Inet4Address && it.isSiteLocalAddress }
                    val secret = ByteArray(16).also { SecureRandom().nextBytes(it) }
                    val key = SecretKeySpec(secret, "AES")
                    ServerSocket(0, 3, ip).use { server ->
                        server.soTimeout = 2000
                        listener = server
                        withContext(Dispatchers.Main) {
                            code = "${ip.hostAddress}:${server.localPort}/" + Base64.encodeToString(secret, Base64.NO_WRAP)
                            state = "等待同一局域网的网页配对"
                            last = SystemClock.elapsedRealtime()
                        }
                        while (isActive) {
                            val socket = try { server.accept() } catch (_: SocketTimeoutException) { null }
                            if (socket != null) socket.use {
                                try { handle(it, key) } catch (e: Exception) { if (e is CancellationException) throw e }
                            }
                            withContext(Dispatchers.Main) {
                                val elapsed = SystemClock.elapsedRealtime() - last
                                if (elapsed > 30000 && peer.isNotEmpty()) {
                                    folder = ""; state = "网页暂时离线，请切回光鸭网页"
                                }
                                if (elapsed > 300000) { stop(); state = "配对已超时，请重新连接" }
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                if (isActive) { stop(); state = "无法开启联动，请检查 Wi-Fi 和局域网权限" }
            }
        }
    }

    private suspend fun handle(socket: Socket, key: SecretKeySpec) {
        require(socket.inetAddress.isSiteLocalAddress)
        socket.soTimeout = 3000
        val reader = socket.getInputStream().bufferedReader(Charsets.US_ASCII)
        val header = StringBuilder()
        while (!header.endsWith("\r\n\r\n")) {
            val ch = reader.read()
            require(ch >= 0 && header.length < 8192)
            header.append(ch.toChar())
        }
        require(header.startsWith("POST /v1/link HTTP/1."))
        val size = Regex("(?im)^content-length: *([0-9]+)").find(header)!!.groupValues[1].toInt()
        require(size in 40..131072)
        val chars = CharArray(size)
        var pos = 0
        while (pos < size) pos += reader.read(chars, pos, size-pos).also { require(it > 0) }
        val input = Base64.decode(String(chars), Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, input, 0, 12))
        cipher.updateAAD("to-phone".toByteArray())
        val msg = JSONObject(cipher.doFinal(input, 12, input.size - 12).decodeToString())
        val response = withContext(Dispatchers.Main) { exchange(msg).toString() }
        cipher.init(Cipher.ENCRYPT_MODE, key)
        cipher.updateAAD("to-page".toByteArray())
        val body = Base64.encodeToString(cipher.iv + cipher.doFinal(response.toByteArray()), Base64.NO_WRAP)
        socket.getOutputStream().write(("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n$body").toByteArray())
    }

    private fun exchange(msg: JSONObject): JSONObject {
        val seq = msg.getLong("seq")
        val client = msg.getString("peer")
        require(running && seq > lastSeq && client.isNotEmpty() && (peer.isEmpty() || peer == client))
        lastSeq = seq
        last = SystemClock.elapsedRealtime()
        peer = client
        code = ""
        folder = msg.text("folder")
        services = msg.text("services")
        state = if (folder.isEmpty()) "网页目录或账号已变化，请回原目录或重新配对" else "已连接 · $folder"
        val reply = JSONObject().put("peer", peer).put("seq", seq)
        val pending = job ?: return reply
        if (msg.text("ack") == pending.text("id")) {
            acknowledged = true
            for (row in msg.list("updates")) {
                val number = row.getInt("number")
                if (results.containsKey(number)) results[number] = row.text("label").take(120)
            }
            if (msg.optBoolean("done")) { busy = false; job = null }
        } else if (!acknowledged && folder == pending.text("folder")) reply.put("job", pending)
        return reply
    }
}

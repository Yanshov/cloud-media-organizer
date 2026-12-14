package io.github.yanshov.search

import androidx.compose.runtime.*
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

private fun canonical(name: String) = Normalizer.normalize(name, Normalizer.Form.NFC).lowercase()
private fun base(name: String) = name.substringAfterLast('/').substringAfterLast('\\')

internal fun prepareCloudTask(release: JSONObject, info: JSONObject, parent: String): JSONObject {
    val filename = base(release.getString("filename"))
    val expected = release.optInt("fileIndex", -1)
    val request = JSONObject().put("url", release.getString("magnet")).put("parentId", parent)
    val members = mutableListOf<JSONObject>()
    fun flatten(files: List<JSONObject>) {
        for (file in files) {
            if (file.optBoolean("isDir") || file.has("subfiles") && file.list("subfiles").isNotEmpty())
                flatten(file.list("subfiles"))
            else members.add(file)
        }
    }
    flatten(info.list("subfiles"))
    fun matches(file: JSONObject) = canonical(base(file.text("fileName"))) == canonical(filename)
    if (members.isEmpty()) {
        if (info.optBoolean("isDir") || info.optInt("subfilesNum") > 1 || expected > 0 || !matches(info))
            throw DriveError("无法核对单文件")
        return request.put("newName", base(info.getString("fileName")))
    }
    fun index(file: JSONObject) = if (file.isNull("fileIndex")) 0 else file.optInt("fileIndex", -1)
    val file = members.singleOrNull { matches(it) && (expected < 0 || expected == index(it)) }
        ?: throw DriveError("文件名或编号不匹配")
    if (index(file) < 0 || members.count { index(it) == index(file) } != 1) throw DriveError("文件编号不唯一")
    return request.put("newName", base(file.getString("fileName")))
        .put("fileIndexes", JSONArray().put(index(file)))
}

class CloudQueue(private val scope: CoroutineScope, private val log: ActivityLog) {
    val tasks = mutableStateMapOf<String, String>()
    private val submitted = mutableSetOf<Pair<String,String>>()
    var running by mutableStateOf(false)
    var visible by mutableStateOf(false)
    var destination by mutableStateOf("")

    fun clear() {
        tasks.clear()
        submitted.clear()
        destination = ""
    }

    fun start(api: DriveApi, path: List<DriveFile>, releases: List<JSONObject>) {
        if (running || releases.isEmpty()) return
        log.record("开始云添加 · ${releases.size} 项")
        running = true
        visible = true
        destination = path.joinToString(" / ") { it.name }.ifEmpty { "全部文件" }
        val parent = path.lastOrNull()?.id.orEmpty()
        tasks.clear()
        val batch = releases.mapIndexed { i, r -> "${i+1} · ${base(r.getString("filename"))}" to r }
        fun report(label: String, status: String) {
            tasks[label] = status
            log.record("云添加 #${label.substringBefore(' ')} · $status")
        }
        batch.forEach { tasks[it.first] = "等待提交" }
        scope.launch {
            val waiting = mutableMapOf<String, String>()
            try {
                val names = mutableSetOf<String>()
                var page = 0
                do {
                    val part = withContext(Dispatchers.IO) { api.files(parent, page++) }
                    val count = names.size
                    names.addAll(part.files.map { canonical(it.name) })
                    if (names.size == count && names.size < part.total) throw DriveError("目录列表不完整")
                } while (names.size < part.total)
                for ((label, release) in batch) {
                    val key = parent to canonical(base(release.getString("filename")))
                    if (key.second in names || key in submitted) {
                        report(label, "已有同名文件或已提交，跳过")
                        continue
                    }
                    tasks[label] = "核对文件"
                    try {
                        val request = withContext(Dispatchers.IO) {
                            val data = api.cloud("resolve_res", JSONObject().put("url", release.getString("magnet")))
                            prepareCloudTask(release, data.getJSONObject("data").getJSONObject("btResInfo"), parent)
                        }
                        submitted.add(key)
                        tasks[label] = "提交中"
                        val result = withContext(Dispatchers.IO) { api.cloud("create_task", request) }
                        val id = result.optJSONObject("data")?.text("taskId").orEmpty().ifBlank { result.text("taskId") }
                        if (id.isBlank() || id == "0") report(label, "任务号未确认，请在光鸭核对")
                        else {
                            waiting[label] = id
                            report(label, "已提交 · $id")
                        }
                    } catch (e: CancellationException) { throw e }
                    catch (e: Exception) {
                        val reason = (e as? DriveError)?.message ?: "请求失败"
                        report(label, if (key in submitted) "$reason，提交结果待核对，请查看光鸭任务"
                            else "解析失败 · $reason")
                    }
                    delay(400)
                }
                repeat(60) {
                    if (waiting.isEmpty()) return@launch
                    delay(5000)
                    val statuses = withContext(Dispatchers.IO) {
                        waiting.values.chunked(20).flatMap { ids ->
                            api.cloud("list_task", JSONObject().put("taskIds", JSONArray(ids)))
                                .getJSONObject("data").list("list")
                        }.associateBy { it.text("taskId") }
                    }
                    for ((label, id) in waiting.toMap()) {
                        val task = statuses[id] ?: continue
                        val status = task.optInt("status", -1)
                        val message = when {
                            task.optBoolean("fileDeleted") -> "文件已删除"
                            status == 0 -> "排队中"
                            status == 1 -> "下载中"
                            status == 2 -> "光鸭任务完成"
                            status == 3 -> "云添加失败"
                            status == 4 -> "任务已取消"
                            status == 5 -> "部分完成，请核对"
                            else -> "等待光鸭状态"
                        }
                        if (status in 2..5 || task.optBoolean("fileDeleted")) {
                            report(label, "$message · $id")
                            waiting.remove(label)
                            if (status == 3 || status == 4) submitted.remove(parent to canonical(label.substringAfter(" · ")))
                        } else tasks[label] = "$message · $id"
                    }
                }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) {
                val stage = if (waiting.isEmpty()) "目录核对失败" else "任务进度查询失败"
                log.record("$stage · ${(e as? DriveError)?.message ?: "请检查网络后重试"}")
                for ((label, _) in batch) if (tasks[label] == "等待提交") report(label, "目录核对失败，未提交")
            } finally {
                for ((label, id) in waiting) report(label, "已提交，进度请在光鸭核对 · $id")
                running = false
            }
        }
    }
}

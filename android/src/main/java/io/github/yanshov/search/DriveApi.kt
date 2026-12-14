package io.github.yanshov.search

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class DriveFile(val id: String, val name: String, val folder: Boolean, val size: Long)
data class DrivePageData(val files: List<DriveFile>, val total: Long)
class DriveError(message: String) : Exception(message)

internal fun validLoginApp(id: String) =
    id.matches(Regex("[a-zA-Z0-9_-]{1,128}")) && !id.startsWith("dvlp_", ignoreCase = true)

class DriveApi(private val clientId: String, private val access: String = "",
    private val http: OkHttpClient = OkHttpClient.Builder().followRedirects(false)
        .retryOnConnectionFailure(false).callTimeout(20, TimeUnit.SECONDS).build()) {
    private fun loginResponse(stage: String, status: Int, raw: String): JSONObject {
        val body = runCatching { JSONObject(raw) }.getOrNull()
        val data = body?.optJSONObject("data")
        val reasons = listOfNotNull(body, data).flatMap { node ->
            listOf(node.text("error"), node.text("code")).map { it.trim().lowercase() }
        }.filterNot { it.isBlank() || it == "0" }
        if (status !in 200..299 || body == null || reasons.isNotEmpty() || !body.optBoolean("success", true)) {
            // Report only known categories. A response may contain phone numbers or tokens.
            val hint = when {
                status == 429 || reasons.any { it in setOf("too_many_requests", "rate_limit_exceeded") } ->
                    "请求过于频繁，请稍后再试"
                reasons.any { it in setOf("invalid_client", "unauthorized_client", "client_not_found", "invalid_client_id") } ->
                    "光鸭未识别或未授权此登录应用"
                reasons.any { it in setOf("captcha_required", "captcha_invalid") } ->
                    "光鸭要求人机验证，请使用官方渠道"
                reasons.any { it in setOf("invalid_verification_code", "verification_code_expired") } ->
                    "验证码无效或已过期"
                status == 404 -> "服务未说明具体原因"
                body == null -> "响应格式异常"
                else -> "光鸭未接受本次请求"
            }
            throw DriveError("${stage}失败 · HTTP $status · $hint")
        }
        if (data != null) {
            for (key in listOf("url", "captcha_url", "captcha_token", "verification_id", "verification_token", "access_token")) {
                if (body.text(key).isBlank() && data.text(key).isNotBlank()) body.put(key, data.text(key))
            }
        }
        return body
    }

    private fun request(builder: Request.Builder, data: JSONObject, stage: String = "光鸭请求"): JSONObject {
        val request = builder.post(data.toString().toRequestBody("application/json".toMediaType())).build()
        http.newCall(request).execute().use { response ->
            if (stage != "光鸭请求") return loginResponse(stage, response.code, response.body?.string().orEmpty())
            if (!response.isSuccessful) {
                val hint = when (response.code) {
                    429 -> "，请求过于频繁，请稍后再试"
                    else -> ""
                }
                throw DriveError("$stage 失败 · HTTP ${response.code}$hint")
            }
            val body = JSONObject(response.body!!.string())
            val code = if (!body.has("code") && body.has("data") && body.optString("msg").equals("success", true)) 0 else body.getInt("code")
            if (code != 0) throw DriveError(when (code) {
                18010 -> "请求过于频繁，请稍后再试"
                18013 -> "光鸭服务繁忙，请稍后再试"
                18025 -> "当前账号未开通这项接口"
                else -> "光鸭返回 $code，请核对账号权限和设备时间"
            })
            return body
        }
    }

    private fun auth(path: String, stage: String, fields: JSONObject, device: String, proof: String = ""): JSONObject {
        if (!validLoginApp(clientId)) throw DriveError("未配置可用于短信登录的应用 ID")
        val builder = Request.Builder().url("https://account.guangyapan.com/v1/$path")
            .header("X-Client-Id", clientId).header("X-Device-Id", device)
        if (proof.isNotBlank()) builder.header("X-Captcha-Token", proof)
        return request(builder, fields.put("client_id", clientId), stage)
    }

    fun sendCode(phone: String, device: String): String {
        val meta = JSONObject().put("phone_number", phone).put("username", phone).put("VERIFICATION_PHONE", phone)
        val init = auth("shield/captcha/init", "短信验证初始化", JSONObject()
            .put("action", "POST:/v1/auth/verification").put("device_id", device).put("meta", meta), device)
        if (init.text("url").isNotBlank() || init.text("captcha_url").isNotBlank())
            throw DriveError("光鸭要求额外人机验证，请使用官方渠道")
        val proof = init.text("captcha_token").ifBlank { throw DriveError("短信验证初始化未完成，未发送短信") }
        val result = auth("auth/verification", "发送短信", JSONObject()
            .put("phone_number", phone).put("target", "ANY"), device, proof)
        return result.text("verification_id").ifBlank { throw DriveError("未获得短信验证编号，请确认客户端权限") }
    }

    fun signIn(phone: String, challenge: String, code: String, device: String): String {
        val verified = auth("auth/verification/verify", "校验短信", JSONObject()
            .put("verification_id", challenge).put("verification_code", code), device)
        val proof = verified.text("verification_token").ifBlank { throw DriveError("短信验证未通过") }
        val result = auth("auth/signin", "账号登录", JSONObject().put("username", phone)
            .put("verification_token", proof).put("verification_code", code), device)
        return result.text("access_token").ifBlank { throw DriveError("账号未授权登录") }
    }

    private fun accountPost(path: String, data: JSONObject): JSONObject {
        check(access.isNotBlank())
        return request(Request.Builder().url("https://api.guangyapan.com/$path")
            .header("Authorization", "Bearer $access").header("Dt", "4"), data)
    }

    fun cloud(action: String, data: JSONObject): JSONObject {
        require(action in setOf("resolve_res", "create_task", "list_task"))
        return accountPost("cloudcollection/v1/$action", data)
    }

    private fun post(operation: String, data: JSONObject): JSONObject {
        val service = if (operation == "rename") "nd.bizuserres.s" else "userres"
        return accountPost("$service/v1/file/$operation", data)
    }

    fun files(parent: String, page: Int): DrivePageData {
        val data = post("get_file_list", JSONObject().put("parentId", parent).put("page", page)
            .put("pageSize", 100).put("orderBy", 0).put("sortType", 0)).getJSONObject("data")
        val total = data.getLong("total")
        val list = if (total == 0L && data.isNull("list")) emptyList() else {
            val items = data.getJSONArray("list")
            List(items.length()) { index ->
                val item = items.getJSONObject(index)
                DriveFile(item.getString("fileId"), item.getString("fileName"),
                    item.getInt("resType") == 2, item.optLong("fileSize", -1))
            }
        }
        return DrivePageData(list, total)
    }

    fun rename(file: DriveFile, name: String) {
        require(name.length in 1..255 && name != file.name && name.isNotBlank() && '/' !in name && '\\' !in name)
        post("rename", JSONObject().put("fileId", file.id).put("newName", name))
    }
}

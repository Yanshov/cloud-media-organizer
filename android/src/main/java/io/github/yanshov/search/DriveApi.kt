package io.github.yanshov.search

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.TimeUnit

data class DriveFile(val id: String, val name: String, val folder: Boolean, val size: Long)
data class DrivePageData(val files: List<DriveFile>, val total: Long)
class DriveError(message: String) : Exception(message)

// Developer API of the user's own account. No redirects, automatic retries or arbitrary destinations.
class DriveApi(private val clientId: String, private val secret: String, val sms: Boolean = false,
    private val http: OkHttpClient = OkHttpClient.Builder().followRedirects(false)
        .retryOnConnectionFailure(false).callTimeout(20, TimeUnit.SECONDS).build()) {
    private fun request(builder: Request.Builder, data: JSONObject, login: Boolean = false): JSONObject {
        val request = builder.post(data.toString().toRequestBody("application/json".toMediaType())).build()
        http.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw DriveError("光鸭请求失败 · HTTP ${response.code}")
            val body = JSONObject(response.body!!.string())
            if (login) {
                if (body.has("error") || body.optInt("code", 0) != 0)
                    throw DriveError("光鸭未通过验证，请检查客户端权限、验证码或额外验证要求")
                return body
            }
            val code = if (sms && !body.has("code") && body.has("data") && body.optString("msg").equals("success", true)) 0 else body.getInt("code")
            if (code != 0) throw DriveError(when (code) {
                18010 -> "请求过于频繁，请稍后再试"
                18013 -> "光鸭服务繁忙，请稍后再试"
                18025 -> "当前开发者账号未开通这项接口"
                else -> "光鸭返回 $code，请核对账号权限和设备时间"
            })
            return body
        }
    }

    private fun auth(path: String, fields: JSONObject): JSONObject {
        return request(Request.Builder().url("https://account.guangyapan.com/v1/auth/$path")
            .header("X-Client-Id", clientId), fields.put("client_id", clientId), true)
    }

    fun sendCode(phone: String): String {
        val result = auth("verification", JSONObject().put("phone_number", phone).put("target", "ANY"))
        return result.text("verification_id").ifBlank { throw DriveError("未获得短信验证编号，请确认客户端权限") }
    }

    fun signIn(phone: String, challenge: String, code: String): String {
        val verified = auth("verification/verify", JSONObject().put("verification_id", challenge)
            .put("verification_code", code))
        val proof = verified.text("verification_token").ifBlank { throw DriveError("短信验证未通过") }
        val result = auth("signin", JSONObject().put("username", phone).put("verification_token", proof)
            .put("verification_code", code))
        return result.text("access_token").ifBlank { throw DriveError("账号未授权登录") }
    }

    private fun accountPost(path: String, data: JSONObject): JSONObject {
        check(sms && secret.isNotBlank())
        return request(Request.Builder().url("https://api.guangyapan.com/$path")
            .header("Authorization", "Bearer $secret").header("Dt", "4"), data)
    }

    fun cloud(action: String, data: JSONObject): JSONObject {
        require(action in setOf("resolve_res", "create_task", "list_task"))
        return accountPost("cloudcollection/v1/$action", data)
    }

    private fun post(operation: String, data: JSONObject): JSONObject {
        if (sms) {
            val service = if (operation == "rename") "nd.bizuserres.s" else "userres"
            return accountPost("$service/v1/file/$operation", data)
        }
        val nonce = UUID.randomUUID().toString().replace("-", "")
        val time = System.currentTimeMillis() / 1000
        val input = "client_id=$clientId&client_secret=$secret&nonce=$nonce&timestamp=$time"
        val raw = MessageDigest.getInstance("MD5").digest(input.toByteArray())
        val sign = MessageDigest.getInstance("SHA-512").digest(raw).joinToString("") { "%02x".format(it) }
        val request = Request.Builder().url("https://dapi.guangyapan.com/userres/v1/file/$operation")
            .header("client_id", clientId).header("nonce", nonce).header("timestamp", time.toString())
            .header("sign", sign)
        return request(request, data)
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

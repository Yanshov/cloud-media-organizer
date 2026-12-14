package io.github.yanshov.search

import okhttp3.*
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class CloudTest {
    @Test fun logKeepsLatest300AndClears() {
        val log = ActivityLog()
        repeat(305) { log.record("事件 $it") }
        assertEquals(300, log.entries.size)
        assertTrue(log.entries.first().endsWith("事件 304"))
        assertTrue(log.entries.last().endsWith("事件 5"))
        log.entries.clear()
        assertTrue(log.entries.isEmpty())
    }

    @Test fun loginFailureDoesNotEchoResponse() {
        val api = DriveApi("test", "", mock { """{"error":"sensitive-example"}""" })
        val error = assertThrows(DriveError::class.java) { api.sendCode("test", "device") }
        assertFalse(error.message.orEmpty().contains("sensitive-example"))
    }

    private val release = JSONObject().put("filename","圆桌派.S02E02.mkv").put("fileIndex", 7).put("magnet","magnet:?demo")
    private val sample = JSONObject("""{"subfiles":[{"fileName":"圆桌派.S02E01.mkv","fileIndex":1},{"isDir":true,"subfiles":[{"fileName":"圆桌派.S02E02.mkv","fileIndex":7}]}]}""")

    @Test fun selectsOnlyRequestedIndex() {
        val task = prepareCloudTask(release,sample,"123")
        assertEquals("[7]",task.getJSONArray("fileIndexes").toString())
        assertEquals("123",task.getString("parentId"))
    }
    @Test fun rejectsChangedEpisode() {
        assertThrows(DriveError::class.java) { prepareCloudTask(release.put("fileIndex",1),sample,"") }
    }
    @Test fun rejectsDuplicateFileIndex() {
        sample.getJSONArray("subfiles").getJSONObject(0).put("fileIndex",7)
        assertThrows(DriveError::class.java) { prepareCloudTask(release,sample,"") }
    }
    @Test fun refusesUnverifiedSingleFile() {
        assertThrows(DriveError::class.java) { prepareCloudTask(release,JSONObject().put("fileName","wrong.mkv"),"") }
    }

    private fun mock(handler: (Request)->String) = OkHttpClient.Builder().addInterceptor { chain ->
        Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1).code(200).message("OK")
            .body(handler(chain.request()).toResponseBody()).build()
    }.build()

    @Test fun rejectsMissingAndPersonalIdsBeforeSending() {
        for (id in listOf("", "dvlp_example", "bad id")) {
            val api = DriveApi(id, "", mock { error("unexpected network call") })
            assertThrows(DriveError::class.java) { api.sendCode("example", "device") }
        }
    }
    @Test fun interactiveChallengeStopsBeforeSending() {
        var count = 0
        val api = DriveApi("app", "", mock {
            count++
            """{"url":"https://example.invalid","captcha_token":"example"}"""
        })
        assertThrows(DriveError::class.java) { api.sendCode("example", "device") }
        assertEquals(1, count)
    }
    @Test fun wrappedLoginFieldsAndEmptyErrorAreAccepted() {
        val api = DriveApi("app", "", mock {
            if (it.url.encodedPath.endsWith("/init")) """{"code":0,"error":"","data":{"captcha_token":"test"}}"""
            else """{"error":null,"data":{"verification_id":"ok"}}"""
        })
        assertEquals("ok", api.sendCode("example", "device"))
    }

    @Test fun wrappedChallengeDoesNotSendSms() {
        val api = DriveApi("app", "", mock {
            assertTrue(it.url.encodedPath.endsWith("/init"))
            """{"captcha_token":"test","data":{"url":"https://example.invalid"}}"""
        })
        assertThrows(DriveError::class.java) { api.sendCode("example", "device") }
    }

    private fun smsFailure(body: String): String {
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val init = chain.request().url.encodedPath.endsWith("/init")
            Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1)
                .code(if (init) 200 else 404).message("mock")
                .body((if (init) """{"captcha_token":"test"}""" else body).toResponseBody()).build()
        }.build()
        val error = assertThrows(DriveError::class.java) { DriveApi("app", "", client).sendCode("example", "device") }
        return error.message.orEmpty()
    }

    @Test fun identifiesSms404() {
        val failure = smsFailure("<html>Not found</html>")
        assertTrue(failure.contains("发送短信失败 · HTTP 404"))
        assertFalse(failure.contains("未找到接口"))
    }

    @Test fun handlesUnknownAppWithoutEchoingServerBody() {
        val failure = smsFailure("""{"error":"invalid_client","message":"sensitive-example"}""")
        assertTrue(failure.contains("未识别或未授权"))
        assertFalse(failure.contains("sensitive-example"))
    }
    @Test fun listsAndRenames() {
        val api = DriveApi("demo","dummy",mock { request ->
            assertEquals("api.guangyapan.com",request.url.host)
            assertEquals("Bearer dummy", request.header("Authorization"))
            if (request.url.encodedPath.endsWith("rename")) """{"code":0}"""
            else """{"code":0,"data":{"total":1,"list":[{"fileId":"234","fileName":"剧集","resType":2}]}}"""
        })
        val folder = api.files("",0).files.single()
        assertTrue(folder.folder)
        api.rename(folder,"剧集2")
    }
    @Test fun smsAndCloudCallsUseSeparateHosts() {
        val client = mock { request ->
            if (request.url.host == "account.guangyapan.com") {
                assertNull(request.header("Authorization"))
                assertEquals("device", request.header("X-Device-Id"))
                if (request.url.encodedPath.endsWith("/verification"))
                    assertEquals("test-init", request.header("X-Captcha-Token"))
                when (request.url.encodedPath.substringAfterLast('/')) {
                    "init" -> """{"captcha_token":"test-init"}"""
                    "verification" -> """{"verification_id":"example"}"""
                    "verify" -> """{"verification_token":"test-proof"}"""
                    "signin" -> """{"access_token":"demo-session"}"""
                    else -> error("unexpected")
                }
            } else {
                assertEquals("api.guangyapan.com",request.url.host)
                assertEquals("Bearer demo-session",request.header("Authorization"))
                """{"code":0,"data":{"list":[],"total":0}}"""
            }
        }
        val login = DriveApi("test","",client)
        val id = login.sendCode("test", "device")
        val api = DriveApi("test",login.signIn("test",id,"test","device"),client)
        assertEquals(0L,api.files("",0).total)
        api.cloud("list_task",JSONObject())
    }
    @Test fun handlesBusinessFailure() {
        val api = DriveApi("test","test",mock { """{"code":18025}""" })
        assertThrows(DriveError::class.java) { api.files("",0) }
    }
}

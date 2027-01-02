package org.projectcardinal.bridge

import com.google.gson.GsonBuilder
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import org.projectcardinal.protocol.LinkWire
import java.io.IOException
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.security.SecureRandom
import java.time.Duration
import java.util.Base64
import java.util.HexFormat
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** One authenticated transport per plugin instance. No Bukkit objects cross this boundary. */
class CardinalHttp(base: String, @JvmField val node: String, key: String?) : AutoCloseable {
    private val endpoint = URI.create(base)
    private val secret: SecretKeySpec
    private val random = SecureRandom()
    private val client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
        .followRedirects(HttpClient.Redirect.NEVER).build()

    init {
        require(node == "main" || node == "dungeon")
        require(key != null && key.trim().toByteArray().size >= 32) { "Set CARDINAL_NODE_SECRET" }
        require(endpoint.host != null && endpoint.userInfo == null && endpoint.rawQuery == null &&
            endpoint.fragment == null && endpoint.path in listOf("", "/"))
        require(endpoint.scheme == "https" || (endpoint.scheme == "http" &&
            endpoint.host in setOf("127.0.0.1","[::1]","localhost"))) { "Use HTTPS for remote Brain" }
        secret = SecretKeySpec(key.toByteArray(), "HmacSHA256")
    }

    @JvmOverloads
    fun call(route: String, data: Any?, lease: String = ""): JsonObject {
        require(route.matches(Regex("/internal/neuron/[a-z/-]+")) ||
            (route == "/internal/realm/player" && data != null && lease.isNotEmpty()) ||
            (data == null && route.matches(Regex("/internal/worldgen/floor/[0-9]{1,3}/anchors"))))
        val method = if (data == null) "GET" else "POST"
        val body = if (data == null) "" else json.toJson(mapOf("data" to data))
        val time = System.currentTimeMillis().toString()
        val nonce = HexFormat.of().formatHex(ByteArray(16).also(random::nextBytes))
        val input = listOf("cardinal-http-v2", time, node, nonce, method, route, lease, body).joinToString("\n")
        val mac = Mac.getInstance("HmacSHA256").apply { init(secret) }
        val signature = HexFormat.of().formatHex(mac.doFinal(input.toByteArray()))
        val request = HttpRequest.newBuilder(endpoint.resolve(route)).timeout(Duration.ofSeconds(5))
            .header("x-cardinal-version","2").header("x-cardinal-nonce",nonce)
            .header("x-cardinal-node",node).header("x-cardinal-timestamp",time)
            .header("x-cardinal-signature",signature).header("Content-Type","application/json")
        if (lease.isNotEmpty()) request.header("x-cardinal-lease",lease)
        if (data != null) request.POST(HttpRequest.BodyPublishers.ofString(body))
        val response = client.send(request.build(),HttpResponse.BodyHandlers.ofString())
        if (response.statusCode() !in 200..299) throw IOException("Brain HTTP ${response.statusCode()}")
        return JsonParser.parseString(response.body()).asJsonObject
    }

    fun anchors(floor: Int): FloorPlan {
        require(floor in 1..100)
        return FloorPlan.decode(floor,call("/internal/worldgen/floor/$floor/anchors",null))
    }

    fun panel(uuid: java.util.UUID, nonce: String, lease: String, intent: LinkWire.PanelRequest): ByteArray {
        val session = mapOf("uuid" to uuid, "nonce" to nonce)
        val descriptor = call("/internal/neuron/panel",session,lease)
        val request = mapOf("descriptorRevision" to descriptor.get("revision").asInt,
            "requestId" to intent.requestId, "actionId" to intent.actionId)
        val result = call("/internal/neuron/panel-action",session + ("request" to request),lease)
        require(result.get("requestId").asString == intent.requestId)
        return json.toJson(result).toByteArray().also { require(it.size in 2..4096) }
    }

    override fun close() = client.shutdown()

    companion object {
        private val json = GsonBuilder().disableHtmlEscaping().create()

        @JvmStatic fun nonce(bytes: ByteArray) = LinkWire.readChallenge(bytes)

        @JvmStatic fun packet(version: Byte, base64: String, length: Int): ByteArray {
            require(version.toInt() == LinkWire.VERSION)
            val raw = Base64.getDecoder().decode(base64)
            require(raw.size == length)
            return when (length) {
                44 -> LinkWire.hello(raw)
                64 -> byteArrayOf(version) + raw
                else -> throw IllegalArgumentException("Unexpected packet")
            }
        }
    }
}

package org.projectcardinal.bridge

import com.google.gson.JsonArray
import com.google.gson.JsonObject
import org.projectcardinal.protocol.LinkWire
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.util.UUID

/** Per authenticated profile. Only Paper's event adapter holds the Bukkit player. */
open class LinkSession(
    private val transport: CardinalHttp,
    @JvmField val uuid: UUID,
    name: String,
) {
    enum class Phase { ADMITTED, CHALLENGED, APPROVED, CLOSED }

    @Volatile var phase = Phase.ADMITTED
        private set

    // This opaque ID can travel to clients. The lease never enters any game payload.
    @JvmField val instanceId = "run_" + UUID.randomUUID()
    private val lease: String
    val quietArrival: Boolean
    val sanctuary: String?
    private val hello: ByteArray
    private lateinit var challenge: String

    init {
        val id = identity(transport)
        hello = CardinalHttp.packet(2,id.get("publicKey").asString,44)
        val ticket = transport.call(ROOT+"admit",mapOf("uuid" to uuid,"username" to name))
        lease = UUID.fromString(ticket.get("lease").asString).toString()
        quietArrival = ticket.get("quietArrival")?.asBoolean ?: false
        sanctuary = if (transport.node == "main") ticket.getAsJsonObject("sanctuary")?.get("sanctuary")?.asString else null
    }

    /** Only player operations go through this path. Never forward an identity or role from the caller. */
    fun realm(operation: String, fields: JsonObject, requestId: UUID): JsonObject {
        check(approved())
        require(operation.matches(Regex("[a-zA-Z][a-zA-Z0-9_]{0,63}")) && operation != "sanctuaryArrival")
        val request=mapOf("uuid" to uuid,"nonce" to challenge,"requestId" to requestId,
            "op" to operation,"args" to fields)
        return transport.call("/internal/realm/player",request,lease)
    }

    fun confirmExtraction() {
        check(approved() && sanctuary != null && transport.node == "main")
        val request = mapOf("uuid" to uuid, "nonce" to challenge, "op" to "sanctuaryArrival",
            "args" to mapOf("sanctuary" to sanctuary), "requestId" to UUID.randomUUID())
        check(transport.call("/internal/realm/player", request, lease).get("arrived").asBoolean)
    }

    fun hello() = hello.copyOf()
    fun approved() = phase == Phase.APPROVED

    @Synchronized fun prove(frame: ByteArray): ByteArray {
        check(phase == Phase.ADMITTED)
        challenge = LinkWire.readChallenge(frame)
        val request = mapOf("uuid" to uuid, "nonce" to challenge, "version" to "26.4", "protocol" to LinkWire.VERSION)
        val proof = transport.call(ROOT+"link",request,lease)
        phase = Phase.CHALLENGED
        return CardinalHttp.packet(2,proof.get("signature").asString,64)
    }

    @Synchronized fun approve(mods: JsonArray) {
        check(phase == Phase.CHALLENGED)
        val report = mapOf("uuid" to uuid,"nonce" to challenge,"mods" to mods,"floorPolicy" to 1)
        val allowed = transport.call(ROOT+"mods",report,lease).getAsJsonPrimitive("allowed")
        check(allowed.isBoolean && allowed.asBoolean)
        phase = Phase.APPROVED
    }

    fun play(operation: String, fields: Map<String,*>): JsonObject {
        check(approved())
        require(operation in operations)
        require(fields.keys.none { it in reserved })
        val body = mapOf<String,Any?>("uuid" to uuid, "nonce" to challenge) + fields
        return transport.call(ROOT+operation,body,lease)
    }

    fun panel(request: LinkWire.PanelRequest): ByteArray {
        check(approved())
        return transport.panel(uuid,challenge,lease,request)
    }

    fun heartbeat() { transition("heartbeat") }
    fun heartbeatWithBanners():JsonObject {
        check(approved())
        return transport.call(ROOT+"heartbeat",mapOf("uuid" to uuid,"lease" to lease,"banners" to 1))
    }
    fun cancel() = transition("cancel")
    fun prepare(target: String) {
        require(target != transport.node && target in destinations)
        transition("prepare",target)
    }

    private fun transition(operation: String, target: String? = null) {
        check(approved())
        transport.call(ROOT+operation,mapOf("uuid" to uuid,"lease" to lease,"target" to target))
    }

    @Synchronized fun release() {
        if (phase == Phase.CLOSED) return
        phase = Phase.CLOSED
        transport.call(ROOT+"release",mapOf("uuid" to uuid,"lease" to lease))
    }

    companion object {
        private const val ROOT = "/internal/neuron/"
        private val reserved = setOf("uuid","nonce","lease")
        private val operations = setOf("scene","stage","cinematic-end","mastery","action","vitals","cartography","studio","floor-policy")
        internal val destinations = setOf("main","dungeon")

        @JvmStatic fun identity(api: CardinalHttp): JsonObject {
            val result = api.call(ROOT+"identity",null)
            require(result.get("protocol").asInt == LinkWire.VERSION &&
                result.get("version").asString == "26.4" && result.get("features").asInt == LinkWire.FEATURES)
            return result
        }
    }
}

/** Velocity Bungee-compatible Connect. This requests a switch, never commits ownership. */
object ProxySwitch {
    @JvmStatic fun encode(target: String): ByteArray {
        require(target in LinkSession.destinations)
        val bytes = ByteArrayOutputStream()
        DataOutputStream(bytes).use { out ->
            out.writeUTF("Connect")
            out.writeUTF(target)
        }
        return bytes.toByteArray()
    }
}

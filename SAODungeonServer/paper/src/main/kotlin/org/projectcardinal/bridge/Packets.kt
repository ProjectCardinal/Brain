package org.projectcardinal.bridge

import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import org.projectcardinal.protocol.LinkWire
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets

class ModFrames {
    private var count = 0
    private var index = 0
    private var size = 0
    private val mods = JsonArray()

    fun append(data: ByteArray): JsonArray? {
        size += data.size
        require(size <= LinkWire.MAX_REPORT)
        val input = ByteBuffer.wrap(data)
        val chunk = LinkWire.Chunk.read(input)
        require(chunk.index == index && (index == 0 || count == chunk.count))
        count = chunk.count
        val entries = JsonParser.parseString(StandardCharsets.UTF_8.newDecoder().decode(input).toString()).asJsonArray
        require(entries.size() in 1..LinkWire.PER_CHUNK && (index+1 == count || entries.size() == LinkWire.PER_CHUNK))
        mods.addAll(entries)
        return if (++index == count) mods else null
    }
}

sealed interface Intent {
    data class Panel(val request: org.projectcardinal.protocol.LinkWire.PanelRequest) : Intent
    data class Action(val revision: Long, val action: String) : Intent
    data class Upgrade(val sequence: Long, val id: String, val node: Int) : Intent

    companion object {
        private val id = Regex("[a-z0-9_-]{1,64}")
        private fun JsonObject.identifier(key: String): String {
            val value = getAsJsonPrimitive(key)
            require(value.isString && id.matches(value.asString))
            return value.asString
        }
        private fun JsonObject.number(key: String): Long {
            val value = getAsJsonPrimitive(key)
            require(value.isNumber)
            return value.asString.toLong().also { require(it in 1..9007199254740991L) }
        }
        @JvmStatic fun decode(bytes: ByteArray): Intent {
            require(bytes.size in 1..256)
            val body = JsonParser.parseString(bytes.decodeToString(throwOnInvalidSequence=true)).asJsonObject
            if (body.keySet() == setOf("panel","requestId")) {
                return Panel(LinkWire.PanelRequest(body.get("panel").asString, body.get("requestId").asString))
            }
            if (body.keySet() == setOf("upgrade")) {
                val purchase = body.getAsJsonObject("upgrade")
                require(purchase.keySet() == setOf("sequence","id","node"))
                val slot = purchase.number("node")
                require(slot <= 12)
                return Upgrade(purchase.number("sequence"),purchase.identifier("id"),slot.toInt())
            }
            require(body.keySet() == setOf("revision","action"))
            return Action(body.number("revision"),body.identifier("action"))
        }
    }
}

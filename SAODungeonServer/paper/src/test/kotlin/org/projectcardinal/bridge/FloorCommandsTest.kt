package org.projectcardinal.bridge

import com.google.gson.JsonParser
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.projectcardinal.protocol.FloorRules

class FloorCommandsTest {
    @Test fun privateMessagesAndExitCommands() {
        fun deny(text:String,access:FloorRules)=FloorCommands.deny(text,access) { target ->
            FloorCommands.addressed(target,"Walker","abc123")
        }
        for(cmd in listOf("/minecraft:msg wALker hi","/tell @a hello","/w abc123 hi","/me waves","/tm hello")) {
            assertTrue(deny(cmd,FloorRules.OPEN))
            assertTrue(deny(cmd,FloorRules.WAIT))
        }
        assertFalse(deny("/w Friend hello",FloorRules.OPEN))
        assertTrue(deny("/unknown hello",FloorRules.WAIT))
        assertTrue(deny("/spawn Walker",FloorRules.WAIT))
        assertFalse(deny("/spawn",FloorRules.WAIT))
        assertFalse(deny("/help",FloorRules.WAIT))
        assertFalse(deny("/w Friend hello",FloorRules.OPEN.copy(atlas=false)))
    }
    @Test fun acceptsOnlySupportedRules() {
        val json=JsonParser.parseString("""{"v":1,"floor":88,"atlas":false,"chat":false,"social":false,"publishing":false,"shader":"black_white"}""").asJsonObject
        assertEquals("black_white",FloorRules.read(json).shader)
        for((name,value) in mapOf("v" to "2","floor" to "0","shader" to "\"unknown\"","chat" to "\"false\"")) {
            val invalid=json.deepCopy()
            invalid.add(name,JsonParser.parseString(value))
            assertThrows(IllegalArgumentException::class.java) { FloorRules.read(invalid) }
        }
    }
}

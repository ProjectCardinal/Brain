package org.projectcardinal.bridge

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test

class StudioTest {
    @Test fun boundedClientIntents() {
        for(json in listOf("""{"v":1,"op":"list"}""",
            """{"v":1,"op":"save","entry":{"id":"ore","kind":"item","revision":0,"material":"stone","name":"Ore","damage":1}}""",
            """{"v":1,"op":"give","kind":"item","id":"ore","revision":1}""")) {
            assertEquals(1,StudioWire.parse(json.encodeToByteArray())["v"].asInt)
        }
    }
    @Test fun serverControlsSessionAndAuthorization() {
        for(json in listOf("""{"v":1,"op":"open"}""","""{"v":2,"op":"list"}""",
            """{"v":1,"op":"list","authority":999}""","""{"v":1,"op":"list","uuid":"other"}""",
            """{"v":1,"op":"save","entry":{"commands":[]}}""","[]"," ".repeat(4097))) {
            assertThrows(RuntimeException::class.java) { StudioWire.parse(json.encodeToByteArray()) }
        }
    }
}

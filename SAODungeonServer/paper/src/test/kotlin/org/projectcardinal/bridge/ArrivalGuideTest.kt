package org.projectcardinal.bridge

import com.google.gson.JsonParser
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.projectcardinal.protocol.Banner

class ArrivalGuideTest {
    @Test fun movementDoesNotSpamBoundaries() {
        val guide=ArrivalGuide(8,JsonParser.parseString("""{"name":"The Reach","areas":[
            {"name":"Cellar","recommended":10,"min":[-2,0,-2],"max":[2,5,2]},
            {"name":"Plaza","min":[-8,0,-8],"max":[8,100,8]}]}""").asJsonObject)
        assertEquals(8,guide.entrance.floor)
        assertEquals("floor",guide.entrance.kind)
        assertEquals(Banner.area("Cellar",10),guide.sample(-2,5,0))
        assertNull(guide.sample(1,5,1))
        assertEquals("Plaza",guide.sample(0,6,0)?.title)
        assertNull(guide.sample(9,6,0))
        assertNull(guide.sample(8,6,0))
        assertNull(guide.sample(12,6,0))
        assertEquals("Plaza",guide.sample(8,6,0)?.title)
    }
}

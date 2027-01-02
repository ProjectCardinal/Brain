package org.projectcardinal.bridge

import com.google.gson.Gson
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test

class ReplayTest {
    @Test fun stopAfterHitKeepsLatestHpAndTeleportBoundary() {
        val tape=ReplayTape(2)
        val pose=Sample(0,listOf(0,0,0),0,0,2000,2000,"air",0)
        for(i in 0..1) tape.sample(i,pose)
        tape.sample(0,pose.copy(t=1))
        tape.sample(1,pose.copy(t=1,cut=true))
        tape.observe(Observation(1,0,"hit",target=1,amount=250))
        tape.sample(0,pose.copy(t=1))
        tape.sample(1,pose.copy(t=1,hp=1750))
        assertEquals(2,tape.tracks[1].size)
        assertTrue(tape.tracks[1].last().cut)
        assertEquals(1750,tape.tracks[1].last().hp)
        assertEquals(1,tape.duration)
    }
    @Test fun capture() {
        val tape=ReplayTape(2)
        val a=Sample(0,listOf(0,0,0),0,0,2000,2000,"iron_sword",0)
        tape.sample(0,a)
        tape.sample(1,a.copy(pos=listOf(1500,0,0)))
        tape.observe(Observation(0,0,"hit",1,detail="entity_attack",amount=350))
        tape.sample(0,a.copy(t=1))
        tape.sample(1,a.copy(t=1,pos=listOf(1600,0,0),hp=1650))
        val text=Gson().toJson(tape)
        assertTrue(text.contains("\"version\":1"))
        assertFalse(text.contains("uuid"))
        System.getenv("CARDINAL_REPLAY_TEST_DIR")?.let { dir ->
            java.io.File(dir,"paper-tape.json").writeText(text)
        }
        assertThrows(IllegalArgumentException::class.java) { tape.sample(0,a) }
        assertThrows(IllegalArgumentException::class.java) { tape.observe(Observation(1,0,"hit",2)) }
    }
    @Test fun limit() {
        val tape=ReplayTape(1)
        val event=Observation(0,0,"swing")
        repeat(8192) { assertTrue(tape.observe(event)) }
        assertFalse(tape.observe(event))
        assertThrows(IllegalArgumentException::class.java) { ReplayTape(9) }
    }
}

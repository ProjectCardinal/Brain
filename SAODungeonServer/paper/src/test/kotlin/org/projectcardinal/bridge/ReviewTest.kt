package org.projectcardinal.bridge

import com.google.gson.Gson
import java.nio.file.Files
import java.nio.file.Path
import java.util.concurrent.TimeUnit
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir

class ReviewTest {
    private fun pose(w:ReviewWindow,t:Long,x:Double=t*0.12) {
        w.sample(t,t*50000000,12345678+x,70.0,2.0,0,0,1800,2000,0,"iron_sword",false)
    }
    private fun sample(id:String="00000000-0000-4000-8000-000000000001"):ReviewWindow {
        val w=ReviewWindow()
        for(t in 0L..300L) {
            if(t%4L==0L) pose(w,t)
            if(t==5L) w.event(t,"selection")
            if(t in listOf(148L,192L,250L)) w.event(t,"swing")
        }
        w.flag(300,id,"combat",46,1700000000000)
        for(t in 301L..500L) {
            if(t==445L) w.cut()
            pose(w,t,if(t==399L) t*.12+1.2 else t*.12)
            if(t in 340L..352L) w.event(t,"swing")
            if(t==352L) w.event(t,"strike","ENTITY_ATTACK",410,12345678+t*.12+1.6,70.0,3.0)
            if(t==358L) w.event(t,"damage","ENTITY_ATTACK",200,12345678+t*.12+1,70.0,3.0)
            if(t==433L) w.event(t,"use","POTION")
            if(t==445L) w.event(t,"teleport")
        }
        return w
    }
    @Test fun flagKeepsBothWindowsAndDropsExpiredActions() {
        val case=sample().freeze("complete")
        assertEquals(200,case.flagTick)
        assertEquals(400,case.recording.duration)
        assertEquals(251,case.recording.tracks.single().size)
        assertEquals(20000L,case.elapsedMs.last())
        assertFalse(case.lostEvents)
        assertTrue(case.recording.tracks.single().first().pos.all { it==0 })
        assertFalse(case.recording.actions.any { it.kind=="selection" })
        assertTrue(case.recording.tracks.single().any { it.cut && it.t==345 })
        val text=Gson().toJson(case)
        assertFalse(text.contains("12345678"))
        System.getenv("CARDINAL_REPLAY_TEST_DIR")?.let { java.io.File(it,"review-case.json").writeText(text) }
    }
    @Test fun overflowPreservesPreFlagAndReportsLoss() {
        val w=ReviewWindow()
        for(t in 0L..200L) {
            if(t%4L==0L) pose(w,t)
            repeat(20){ w.event(t,"swing") }
        }
        w.flag(200,"id","combat",0,0)
        for(t in 201L..250L) {
            pose(w,t)
            repeat(25){ w.event(t,"swing") }
        }
        val c=w.freeze("disconnect")
        assertTrue(c.lostEvents)
        assertEquals(384,c.recording.actions.size)
        assertEquals(128,c.recording.actions.count { it.t<=200 })
        assertEquals(250,c.recording.duration)
    }
    @Test fun flagOnJoinAndImmediateStop() {
        val w=ReviewWindow()
        pose(w,5)
        pose(w,5)
        w.flag(5,"id","other",0,0)
        val c=w.freeze("world_change")
        assertEquals(0,c.flagTick)
        assertEquals(1,c.recording.tracks.single().size)
        assertEquals(0,c.recording.duration)
    }
    @Test fun boundedWriter(@TempDir dir:Path) {
        val writer=ReviewWriter(dir){}
        writer.start()
        awaitReady(writer)
        repeat(4) { assertTrue(writer.reserve()) }
        assertFalse(writer.reserve())
        writer.submit(sample(),"complete")
        writer.shutdown()
        val path=Files.list(dir).use { it.findFirst().orElseThrow() }
        assertTrue(path.toString().endsWith(".json"))
        assertTrue(Files.size(path) in 1..ReviewWriter.MAX_SIZE.toLong())
    }
    private fun awaitReady(writer:ReviewWriter) {
        val start=System.nanoTime()
        while(writer.state=="starting" && System.nanoTime()-start<TimeUnit.SECONDS.toNanos(5)) Thread.sleep(2)
        assertEquals("ready",writer.state)
    }
    @Test fun stalledWorkerHoldsOnlyFourCases(@TempDir dir:Path) {
        val stalled=java.util.concurrent.CountDownLatch(1)
        val resume=java.util.concurrent.CountDownLatch(1)
        val writer=ReviewWriter(dir) {
            stalled.countDown()
            resume.await(8,TimeUnit.SECONDS)
        }
        writer.start()
        try {
            awaitReady(writer)
            assertTrue(writer.reserve())
            writer.submit(sample(),"complete")
            assertTrue(stalled.await(3,TimeUnit.SECONDS))
            repeat(3) {
                assertTrue(writer.reserve())
                writer.submit(sample(java.util.UUID.randomUUID().toString()),"complete")
            }
            assertFalse(writer.reserve())
            val live=ReviewWindow()
            for(t in 0L..10000L step 4) pose(live,t)
            live.flag(10000,"id","movement",0,0)
            assertEquals(200,live.freeze("shutdown").flagTick)
            assertTrue(writer.status().contains("busy=4"))
        } finally {
            resume.countDown()
            writer.shutdown()
        }
        assertTrue(writer.status().contains("saved=4 errors=0"))
    }
    @Test fun oversizedTeleportDoesNotDisableLaterJobs(@TempDir dir:Path) {
        val writer=ReviewWriter(dir){}
        writer.start()
        awaitReady(writer)
        val bad=ReviewWindow()
        pose(bad,0)
        bad.flag(0,"id","other",0,0)
        pose(bad,1,150000.0)
        assertTrue(writer.reserve())
        writer.submit(bad,"disconnect")
        assertTrue(writer.reserve())
        writer.submit(sample(),"complete")
        writer.shutdown()
        assertEquals("ready",writer.state)
        assertTrue(writer.status().contains("saved=1 errors=1"))
        assertEquals(1L,Files.list(dir).use { it.count() })
    }
    @Test fun quota(@TempDir dir:Path) {
        repeat(ReviewWriter.MAX_FILES) { Files.createFile(dir.resolve("case-"+it)) }
        val writer=ReviewWriter(dir){}
        writer.start()
        awaitReady(writer)
        assertFalse(writer.reserve())
        writer.shutdown()
    }
    @Test fun loadProbe() {
        val folder=System.getenv("CARDINAL_REPLAY_TEST_DIR") ?: return
        val bean=java.lang.management.ManagementFactory.getThreadMXBean() as com.sun.management.ThreadMXBean
        // Observe allocation on this thread only. No Bukkit, event dispatch, scheduler, disk or Rust in this loop.
        repeat(8){ sample() }
        val start=bean.currentThreadAllocatedBytes
        val windows=Array(128){ReviewWindow()}
        val bytes=bean.currentThreadAllocatedBytes-start
        val nanos=LongArray(12000)
        var samples=0
        val allocatedBefore=bean.currentThreadAllocatedBytes
        for(i in -2000 until nanos.size) {
            val t=i+2000L
            val begin=System.nanoTime()
            for(j in windows.indices) {
                if(j%4==i.and(3)) {
                    pose(windows[j],t)
                    if(i>=0) samples++
                }
                if(j%10==(t%10).toInt()) windows[j].event(t,"swing")
            }
            if(i>=0) nanos[i]=System.nanoTime()-begin
        }
        val allocations=bean.currentThreadAllocatedBytes-allocatedBefore
        nanos.sort()
        val text="128 windows / allocated bytes="+bytes+"\nMeasured ticks="+nanos.size+
            " samples="+samples+"\nRoutine loop allocated bytes including warmup="+allocations+
            "\nWindow update ns p50="+nanos[6000]+" p95="+nanos[11400]+" p99="+nanos[11880]+" max="+nanos.last()
        java.io.File(folder,"review-probe.txt").writeText(text)
        assertEquals(384000,samples)
    }
}

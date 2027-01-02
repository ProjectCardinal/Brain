package org.projectcardinal.bridge

import kotlin.math.roundToLong

/** A subject's pre-flag history and optional post-flag tail. Single owner, handed to the writer once. */
internal class ReviewWindow {
    companion object {
        const val BEFORE = 200
        const val AFTER = 200
        const val STRIDE = 4
        const val SUBJECTS = 128
        const val JOBS = 4
        const val PRE_EVENTS = 128
        const val POST_EVENTS = 256
        const val PRE_FRAMES = BEFORE / STRIDE + 2
        const val MAX_PER_TICK = 12
    }
    private class FrameSlot {
        var tick=0L
        var x=0L; var y=0L; var z=0L
        var yaw=0; var pitch=0; var hp=0; var max=0; var flags=0
        var item="air"
        var cut=false
        var time=0L
        var special=false
    }
    private class EventSlot {
        var tick=0L
        var kind=""
        var detail=""
        var amount=0
        var x=0L; var y=0L; var z=0L
        var located=false
    }

    private class Ring<T>(val slots:Array<T>) {
        var count=0
            private set
        private var start=0
        val full get()=count==slots.size
        fun get(i:Int):T=slots[(start+i)%slots.size]
        fun append():T {
            val next=get(count)
            if(full) start=(start+1)%slots.size else count++
            return next
        }
    }

    private val frames=Ring(Array(PRE_FRAMES){ FrameSlot() })
    private val events=Ring(Array(PRE_EVENTS){ EventSlot() })
    private var tail:Ring<FrameSlot>?=null
    private var later:Ring<EventSlot>?=null
    private var lastEventTick=-1L
    private var eventCount=0
    private var lastLoss=-1L
    private var pendingCut=false
    var flaggedAt=-1L
        private set
    var caseId=""
        private set
    private var reason=""
    private var ping=0
    private var epoch=0L
    val flagged get()=flaggedAt>=0
    fun cut() { pendingCut=true }

    fun sample(t:Long,time:Long,x:Double,y:Double,z:Double,yaw:Int,pitch:Int,hp:Int,max:Int,
               flags:Int,item:String,special:Boolean) {
        val track=tail ?: frames
        val previous=if(track.count>0) track.get(track.count-1) else null
        val same=previous?.tick==t
        check(previous==null || previous.tick<=t)
        check(same || !flagged || !track.full)
        val p=if(same) previous else track.append()
        p.cut=pendingCut || (same && p.cut)
        pendingCut=false
        p.tick=t
        p.time=time
        p.x=(x*1000).roundToLong()
        p.y=(y*1000).roundToLong()
        p.z=(z*1000).roundToLong()
        p.yaw=yaw; p.pitch=pitch; p.hp=hp; p.max=max
        p.item=item; p.flags=flags; p.special=special
    }

    fun event(t:Long,kind:String,detail:String="",amount:Int=0,
              x:Double=Double.NaN,y:Double=0.0,z:Double=0.0) {
        if(lastEventTick!=t) { lastEventTick=t; eventCount=0 }
        val track=later ?: events
        if(eventCount>=MAX_PER_TICK || (flagged && track.full)) {
            lastLoss=t
            return
        }
        eventCount++
        if(track.full) lastLoss=maxOf(lastLoss,track.get(0).tick)
        val e=track.append()
        e.tick=t; e.kind=kind; e.detail=detail; e.amount=amount.coerceIn(0,100000000)
        e.located=x.isFinite()
        if(e.located) {
            e.x=(x*1000).roundToLong()
            e.y=(y*1000).roundToLong()
            e.z=(z*1000).roundToLong()
        }
    }

    fun flag(t:Long,id:String,category:String,pingMs:Int,epochMs:Long) {
        check(!flagged && frames.count>0 && frames.get(frames.count-1).tick==t)
        caseId=id; reason=category; ping=pingMs.coerceIn(0,60000); epoch=epochMs
        flaggedAt=t
        tail=Ring(Array(AFTER){ FrameSlot() })
        later=Ring(Array(POST_EVENTS){ EventSlot() })
    }

    /** The writer alone materializes lists and JSON. Time zero is the first retained real observation. */
    fun freeze(ending:String):ReviewCase {
        check(flagged)
        val first=(0 until frames.count).first { frames.get(it).tick>=flaggedAt-BEFORE }
        val origin=frames.get(first)
        val tape=ReplayTape(1)
        val times=mutableListOf<Long>()
        val special=mutableListOf<Int>()
        fun relative(x:Long,y:Long,z:Long):List<Int> {
            val coords=listOf(x-origin.x,y-origin.y,z-origin.z)
            require(coords.all { it in -100000000L..100000000L })
            return coords.map { it.toInt() }
        }
        fun add(p:FrameSlot) {
            val t=(p.tick-origin.tick).toInt()
            tape.sample(0,Sample(t,relative(p.x,p.y,p.z),p.yaw,p.pitch,p.hp,p.max,p.item.lowercase().take(64),p.flags,p.cut))
            times.add((p.time-origin.time)/1000000)
            if(p.special) special.add(t)
        }
        for(i in first until frames.count) add(frames.get(i))
        val more=checkNotNull(tail)
        for(i in 0 until more.count) add(more.get(i))
        for(ring in listOf(events,checkNotNull(later))) {
            for(i in 0 until ring.count) {
                val e=ring.get(i)
                if(e.tick<origin.tick) continue
                val at=if(e.located) relative(e.x,e.y,e.z) else null
                tape.actions.add(Observation((e.tick-origin.tick).toInt(),0,e.kind,at=at,detail=e.detail.lowercase().take(64),amount=e.amount))
            }
        }
        return ReviewCase(1,caseId,reason,(flaggedAt-origin.tick).toInt(),epoch,ping,
            ending,lastLoss>=origin.tick,times,special,tape)
    }
}

internal data class ReviewCase(
    val version:Int,val id:String,val reason:String,val flagTick:Int,val flaggedUtcMs:Long,
    val pingMs:Int,val ending:String,val lostEvents:Boolean,val elapsedMs:List<Long>,
    val specialTicks:List<Int>,val recording:ReplayTape
)

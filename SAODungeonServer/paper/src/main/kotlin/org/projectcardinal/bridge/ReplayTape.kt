package org.projectcardinal.bridge

/** Data-only capture. Indices are local to one tape. No usernames, chat, UUIDs, absolute positions or item metadata. */
data class Sample(val t:Int, val pos:List<Int>, val yaw:Int, val pitch:Int, val hp:Int, val max:Int,
                  val item:String, val flags:Int, val cut:Boolean=false)
data class Observation(val t:Int,val actor:Int,val kind:String,val target:Int?=null,
                       val at:List<Int>?=null,val detail:String="",val amount:Int=0)

class ReplayTape(players:Int) {
    val version=1
    val hz=20
    var duration=0
        private set
    val tracks=List(players.also { require(it in 1..8) }) { mutableListOf<Sample>() }
    val actions=mutableListOf<Observation>()

    fun sample(index:Int, sample:Sample) {
        require(sample.t in duration..3600 && sample.pos.size==3)
        val track=tracks[index]
        val last=track.lastOrNull()
        require(last!=null || sample.t==0)
        if(last?.t==sample.t) track[track.lastIndex]=sample.copy(cut=last.cut || sample.cut)
        else track.add(sample)
        duration=sample.t
    }

    fun observe(action:Observation):Boolean {
        require(action.t==duration && action.actor in tracks.indices &&
            (action.target==null || action.target in tracks.indices))
        if(actions.size>=8192) return false
        actions.add(action)
        return true
    }
}

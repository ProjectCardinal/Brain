package org.projectcardinal.bridge

import com.google.gson.JsonObject
import org.projectcardinal.protocol.Banner

/** Server-only volumes. The client receives the label for the current location, never the map. */
class ArrivalGuide(val floor:Int,json:JsonObject) {
    private class Site(row:JsonObject) {
        val label=Banner.area(row.get("name").asString,row.get("recommended")?.asInt)
        private fun corner(row:JsonObject,key:String)=row.getAsJsonArray(key).map { it.asInt }.also { require(it.size==3) }
        private val lo=corner(row,"min")
        private val hi=corner(row,"max")
        fun contains(x:Int,y:Int,z:Int,margin:Int=0)=x>=lo[0]-margin && x<=hi[0]+margin &&
            y>=lo[1]-margin && y<=hi[1]+margin && z>=lo[2]-margin && z<=hi[2]+margin
    }
    val entrance=Banner("floor",json.get("name").asString,json.get("recommended")?.asInt,floor)
    private val sites=json.getAsJsonArray("areas").also { require(it.size()<=256) }.map { Site(it.asJsonObject) }
    private var last:Site?=null

    fun sample(x:Int,y:Int,z:Int):Banner? {
        val next=sites.firstOrNull { it.contains(x,y,z) }
        if(next===last || (next==null && last?.contains(x,y,z,2)==true)) return null
        last=next
        return next?.label
    }
}

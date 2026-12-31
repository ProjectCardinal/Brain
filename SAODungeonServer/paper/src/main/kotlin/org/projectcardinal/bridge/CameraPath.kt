package org.projectcardinal.bridge

import com.google.gson.JsonObject
import kotlin.math.floor

/** Chunks traversed by a linear camera, including negative coordinates and diagonal crossings. */
object CameraPath {
    @JvmStatic fun chunks(stage: JsonObject): Set<Long> {
        val chunks = linkedSetOf<Long>()
        fun chunk(x: Double) = floor(x / 16).toInt()
        fun visit(x: Int, z: Int) {
            chunks.add((x.toLong() and 0xffffffffL) or (z.toLong() shl 32))
            require(chunks.size <= 128) { "Split the camera path into smaller shots" }
        }
        var px = 0.0
        var pz = 0.0
        for ((i,frame) in stage.getAsJsonArray("camera").withIndex()) {
            val at = frame.asJsonObject.getAsJsonArray("at")
            val x = at[0].asDouble
            val z = at[2].asDouble
            if (i==0) {
                visit(chunk(x),chunk(z))
                px=x
                pz=z
                continue
            }
            var cx = chunk(px)
            var cz = chunk(pz)
            val dx = x.compareTo(px)
            val dz = z.compareTo(pz)
            fun next(c:Int, step:Int, start:Double, end:Double) =
                if (c == chunk(end)) Double.POSITIVE_INFINITY
                else ((c + if(step>0) 1 else 0)*16.0-start)/(end-start)
            while (cx != chunk(x) || cz != chunk(z)) {
                val tx = next(cx,dx,px,x)
                val tz = next(cz,dz,pz,z)
                if (tx <= tz) cx += dx
                if (tz <= tx) cz += dz
                visit(cx,cz)
            }
            px=x
            pz=z
        }
        return chunks
    }
}

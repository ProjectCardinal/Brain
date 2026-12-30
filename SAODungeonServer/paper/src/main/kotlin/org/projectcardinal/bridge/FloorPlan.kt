package org.projectcardinal.bridge

import com.google.gson.JsonObject
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.util.UUID

/** Immutable data only. The caller resolves approved assets and schedules world work. */
data class FloorPlan(val number: Int, val worldBorder: Int, val anchors: List<Anchor>) {
    data class Anchor(val id: String, val schematic: String, val region: String, val policy: String,
                      val x: Int, val y: Int, val z: Int, val width: Int, val length: Int, val blend: Int)

    companion object {
        fun decode(number: Int, response: JsonObject): FloorPlan {
            require(number in 1..100 && response.get("floor").asInt == number)
            val border = response.get("worldBorderBlocks").asInt
            require(border in 1..60_000_000)
            val entries = response.getAsJsonArray("anchors")
            require(entries.size() in 1..1024)
            val ids = mutableSetOf<String>()
            val parsed = entries.map { entry ->
                val row = entry.asJsonObject
                require(row.get("floor").asInt == number)
                val id = row.get("id").asString
                require(id.matches(Regex("[a-z0-9_-]{1,96}")) && ids.add(id))
                val asset = row.get("schematic").asString
                require(asset.matches(Regex("[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*[.]schem")))
                val origin = row.getAsJsonObject("origin")
                val shape = row.getAsJsonObject("footprint")
                val anchor = Anchor(id,asset,row.get("worldGuardRegionId").asString,row.get("terrainPolicy").asString,
                    origin.get("x").asInt,origin.get("y").asInt,origin.get("z").asInt,
                    shape.get("widthBlocks").asInt,shape.get("lengthBlocks").asInt,
                    row.getAsJsonObject("blendRing").get("blendWidthBlocks").asInt)
                require(anchor.region == "sao_$id" && anchor.policy in setOf("flat_pad","cliff_pad"))
                require(anchor.x in -30_000_000..30_000_000 && anchor.z in -30_000_000..30_000_000 &&
                    anchor.y in -4096..4096 && anchor.width in 1..4096 && anchor.length in 1..4096 &&
                    anchor.blend in 0..128)
                anchor
            }
            return FloorPlan(number,border,java.util.List.copyOf(parsed))
        }
    }
}

/**
 * One writer per world directory. The adapter must check the existing world and
 * reconcile partial work on retry. This ledger cannot atomically commit chunks.
 */
class StampLedger(private val directory: Path) {
    @Synchronized fun stamp(world: UUID, anchor: FloorPlan.Anchor, adapter: Runnable): Boolean {
        require(anchor.id.matches(Regex("[a-z0-9_-]{1,96}")))
        val root = Files.createDirectories(directory.resolve(world.toString()))
        val complete = root.resolve(anchor.id + ".done")
        if (Files.exists(complete)) {
            check(Files.readString(complete) == anchor.toString()) { "Anchor changed. Reconcile before stamping." }
            return false
        }
        val pending = root.resolve(anchor.id + ".pending")
        Files.writeString(pending,anchor.toString())
        adapter.run()
        Files.move(pending,complete,StandardCopyOption.ATOMIC_MOVE)
        return true
    }
}

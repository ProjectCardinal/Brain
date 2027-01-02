package org.projectcardinal.bridge

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import net.kyori.adventure.text.Component
import org.bukkit.Material
import org.bukkit.NamespacedKey
import org.bukkit.entity.Player
import org.bukkit.inventory.ItemStack
import org.bukkit.persistence.PersistentDataType
import org.bukkit.plugin.java.JavaPlugin

/** Paper owns positions, delivery acknowledgements and bearer receipts. All inventory work is synchronous. */
class MapItems(private val plugin:JavaPlugin) {
    private val key=NamespacedKey(plugin,"chart")
    private val worlds=plugin.config.getMapList("maps").associate {
        val floor=it["floor"] as Int
        val scope=it["scope"] as String
        require(floor in 1..100 && scope in setOf("floor","labyrinth","boss"))
        (it["world"] as String) to (floor to scope)
    }
    fun scope(world:String)=worlds[world]?.second
    fun floor(world:String)=worlds[world]?.first
    fun position(player:Player):Map<String,Any> {
        val loc=player.location
        val area=worlds[player.world.name] ?: return emptyMap()
        return mapOf("floor" to area.first,"scope" to area.second,"x" to loc.blockX,"z" to loc.blockZ)
    }

    fun decode(bytes:ByteArray):JsonObject {
        require(bytes.size in 2..256)
        val r=JsonParser.parseString(bytes.decodeToString(throwOnInvalidSequence=true)).asJsonObject
        require(r.get("op").asString in setOf("open","study","stop","publish","copy","pin"))
        require(r.keySet().all {it in setOf("v","op","floor","scope","at","label","page","id") && r[it].isJsonPrimitive})
        if(!r.has("floor")) require(r.get("op").asString=="open")
        return r
    }

    fun token(item:ItemStack?):String? =
        item?.itemMeta?.persistentDataContainer?.get(key,PersistentDataType.STRING)

    fun consume(player:Player,receipt:String) {
        val bag=player.inventory
        for(i in 0 until bag.size) {
            if(token(bag.getItem(i))==receipt) { bag.setItem(i,null); return }
        }
    }

    fun deliver(player:Player,delivery:JsonObject):Boolean {
        val receipt=delivery["token"].asString
        val bag=player.inventory
        if(bag.contents.any { token(it)==receipt }) return true
        val sheet=ItemStack(Material.PAPER)
        val meta=sheet.itemMeta
        meta.persistentDataContainer.set(key,PersistentDataType.STRING,receipt)
        meta.displayName(Component.text("F"+delivery["floor"].asInt+" / "+delivery["scope"].asString+
            "  #"+delivery["edition"].asLong))
        meta.lore(listOf(Component.text("Trade or right-click to add to your atlas.")))
        sheet.itemMeta=meta
        return bag.addItem(sheet).isEmpty()
    }
}

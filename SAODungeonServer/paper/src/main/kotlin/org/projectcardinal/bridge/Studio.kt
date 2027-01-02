package org.projectcardinal.bridge

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import net.kyori.adventure.text.Component
import org.bukkit.NamespacedKey
import org.bukkit.Registry
import org.bukkit.attribute.Attribute
import org.bukkit.attribute.AttributeModifier
import org.bukkit.entity.Player
import org.bukkit.inventory.EquipmentSlotGroup
import org.bukkit.persistence.PersistentDataType
import org.bukkit.plugin.java.JavaPlugin

/** Only raw definitions cross the link. No account IDs, permissions, executable commands or arbitrary NBT. */
object StudioWire {
    const val REQUEST="projectcardinal:studio_request"
    const val RESPONSE="projectcardinal:studio"
    fun parse(bytes:ByteArray):JsonObject {
        require(bytes.size in 2..4096)
        val body=JsonParser.parseString(bytes.decodeToString(throwOnInvalidSequence=true)).asJsonObject
        val keys=when(body["op"].asString) {
            "save" -> setOf("v","op","entry")
            "give" -> setOf("v","op","kind","id","revision")
            "list" -> setOf("v","op")
            else -> error("Unknown operation")
        }
        require(body.keySet()==keys && body["v"].toString()=="1")
        require(body.entrySet().all { (key,value) ->
            if(key=="entry") value.isJsonObject && value.asJsonObject.entrySet().all { it.value.isJsonPrimitive }
            else value.isJsonPrimitive
        })
        return body
    }
}

/** All Bukkit registries and inventory mutations stay on the game thread. */
class Studio(private val plugin:JavaPlugin) {
    private val definition=NamespacedKey(plugin,"studio_definition")
    private val key=Regex("[a-z][a-z0-9_]{0,63}")
    private fun resource(name:String)=NamespacedKey.minecraft(name.also { require(key.matches(it) && it!="air") })
    fun request(data:ByteArray):JsonObject {
        val body=StudioWire.parse(data)
        if(body.has("entry")) {
            val entry=body.getAsJsonObject("entry")
            for(field in listOf("material","icon")) if(entry.has(field))
                require(Registry.ITEM.get(resource(entry[field].asString))!=null)
            if(entry.has("species")) {
                val species=Registry.ENTITY_TYPE.get(resource(entry["species"].asString))
                require(species!=null && species.isAlive && species.isSpawnable)
            }
        }
        return body
    }

    fun failure(player:Player,message:String) {
        val response=JsonObject().apply {
            addProperty("v",1);addProperty("ok",false);addProperty("error",message)
        }
        send(player,response)
    }
    private fun send(player:Player,response:JsonObject) {
        val data=response.toString().toByteArray()
        require(data.size in 2..30000)
        player.sendPluginMessage(plugin,StudioWire.RESPONSE,data)
    }
    fun respond(player:Player,response:JsonObject) {
        try {
            val sample=response.remove("sample")
            if(sample!=null && !give(player,sample.asJsonObject)) {
                failure(player,"Clear an inventory slot before requesting another sample.")
                return
            }
            send(player,response)
        } catch(ex:RuntimeException) {
            plugin.logger.warning("Studio response failed ("+ex.javaClass.simpleName+")")
            failure(player,"Check the saved definition and your inventory before retrying.")
        }
    }
    private fun give(player:Player,entry:JsonObject):Boolean {
        val bag=player.inventory
        val index=bag.firstEmpty()
        if(index<0) return false
        val stack=requireNotNull(Registry.ITEM.get(resource(entry["material"].asString))).createItemStack()
        val meta=stack.itemMeta
        meta.displayName(Component.text("[DEV] "+entry["name"].asString))
        meta.persistentDataContainer.set(definition,PersistentDataType.STRING,entry.toString())
        if(stack.maxStackSize==1) {
            val key=requireNotNull(NamespacedKey.fromString("projectcardinal:item_id"))
            meta.persistentDataContainer.set(key,PersistentDataType.STRING,java.util.UUID.randomUUID().toString())
        }
        val id=entry["id"].asString
        val kind=entry["kind"].asString
        val stat=when(kind) {
            "item" -> "damage"
            "armor" -> "defense"
            "accessory" -> "bonus"
            else -> error("Not equipment")
        }
        val amount=entry[stat].asInt
        val slot=entry["slot"]?.asString ?: "mainhand"
        val group=when(slot) {
            "head" -> EquipmentSlotGroup.HEAD
            "chest" -> EquipmentSlotGroup.CHEST
            "legs" -> EquipmentSlotGroup.LEGS
            "feet" -> EquipmentSlotGroup.FEET
            else -> EquipmentSlotGroup.MAINHAND
        }
        if(kind!="accessory" && amount>0) {
            val attribute=if(kind=="armor") Attribute.ARMOR else Attribute.ATTACK_DAMAGE
            meta.addAttributeModifier(attribute,AttributeModifier(NamespacedKey(plugin,"studio_"+kind+"_"+id),
                amount.toDouble(),AttributeModifier.Operation.ADD_NUMBER,group))
        }
        meta.lore(listOf(Component.text("Development  /  "+id+"  r"+entry["revision"].asInt),
            Component.text(slot+"  ·  "+stat+" +"+amount)))
        stack.itemMeta=meta
        bag.setItem(index,stack)
        return true
    }
}

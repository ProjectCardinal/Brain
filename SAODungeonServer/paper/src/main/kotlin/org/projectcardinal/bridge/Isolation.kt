package org.projectcardinal.bridge

import io.papermc.paper.event.player.AsyncChatEvent
import org.bukkit.Material
import org.bukkit.entity.Player
import org.bukkit.event.*
import org.bukkit.event.block.SignChangeEvent
import org.bukkit.event.inventory.CraftItemEvent
import org.bukkit.event.player.*
import org.projectcardinal.protocol.FloorRules
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/** Main thread publishes immutable snapshots. Chat delivery can run asynchronously. */
class Isolation: Listener {
    private val rules=ConcurrentHashMap<UUID,FloorRules>()
    fun set(player:Player,access:FloorRules) { rules[player.uniqueId]=access }
    fun forget(id:UUID) { rules.remove(id) }
    fun get(player:Player)=rules[player.uniqueId]?:FloorRules.WAIT
    @EventHandler(priority=EventPriority.HIGHEST,ignoreCancelled=true)
    fun chat(event:AsyncChatEvent) {
        if(!get(event.player).chat) event.isCancelled=true
        else event.viewers().removeIf { it is Player && !get(it).chat }
    }

    @EventHandler(priority=EventPriority.HIGHEST,ignoreCancelled=true)
    fun command(event:PlayerCommandPreprocessEvent) {
        event.isCancelled=FloorCommands.deny(event.message,get(event.player)) { target ->
            event.player.server.onlinePlayers.any {
                !get(it).chat && FloorCommands.addressed(target,it.name,it.uniqueId.toString())
            }
        }
    }
    @EventHandler fun lectern(e:io.papermc.paper.event.player.PlayerInsertLecternBookEvent) {
        if(!get(e.player).publishing) e.isCancelled=true
    }
    @EventHandler fun book(e:PlayerEditBookEvent) { if(!get(e.player).publishing) e.isCancelled=true }
    @EventHandler fun sign(e:SignChangeEvent) { if(!get(e.player).publishing) e.isCancelled=true }
    private fun map(type:Material?)=type==Material.MAP || type==Material.FILLED_MAP
    @EventHandler fun use(e:PlayerInteractEvent) {
        if(map(e.item?.type) && !get(e.player).atlas) e.isCancelled=true
    }
    @EventHandler fun craft(e:CraftItemEvent) {
        val p=e.whoClicked as? Player?:return
        if(map(e.recipe.result.type) && !get(p).atlas) e.isCancelled=true
    }
}

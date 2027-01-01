package org.projectcardinal.bridge

import com.google.gson.JsonObject
import org.bukkit.entity.Player
import org.bukkit.event.EventHandler
import org.bukkit.event.EventPriority
import org.bukkit.event.Listener
import org.bukkit.event.entity.EntityDamageByEntityEvent
import org.bukkit.event.entity.PlayerDeathEvent
import org.bukkit.event.player.PlayerChangedWorldEvent
import org.bukkit.event.player.PlayerQuitEvent
import org.bukkit.inventory.ItemStack
import java.util.UUID

/** Only operator-designated duel worlds are gated. Damage is never uncancelled. */
class DuelArenas(private val worlds:Set<String>):Listener {
    private class Duel(val first:Player,val second:Player,val radius:Double) {
        val end=System.nanoTime()+300_000_000_000L
        private fun gear(p:Player)=p.inventory.let { listOf(it.itemInMainHand,it.itemInOffHand)+it.armorContents }
        private val equipment=listOf(first,second).associateWith { p->gear(p).map { it?.clone() } }
        fun inside(p:Player):Boolean {
            if(!p.isOnline || p.isDead || p.world!==first.world || System.nanoTime()>=end) return false
            if(p.location.distanceSquared(p.world.spawnLocation)>radius*radius) return false
            val original=equipment[p] ?: return false
            return gear(p).zip(original).all { (now,then) ->
                if(now==null || then==null) now==then
                else now.isSimilar(then) || (now.type==then.type && withoutWear(now).isSimilar(withoutWear(then)))
            }
        }
        private fun withoutWear(stack:ItemStack)=stack.clone().also { copy ->
            val meta=copy.itemMeta
            if(meta is org.bukkit.inventory.meta.Damageable) { meta.damage=0; copy.itemMeta=meta }
        }
    }
    private val active=mutableMapOf<UUID,Duel>()
    fun accepts(world:String)=world in worlds
    private fun clear(p:Player) {
        val d=active[p.uniqueId] ?: return
        active.remove(d.first.uniqueId)
        active.remove(d.second.uniqueId)
    }
    fun activate(a:Player,b:Player,world:String,answer:JsonObject):Boolean {
        if(world !in worlds || !a.isOnline || !b.isOnline || a.world.name!=world || b.world!==a.world ||
            a.uniqueId in active || b.uniqueId in active || !answer.get("approved").asBoolean) return false
        val terms=answer.getAsJsonObject("terms")
        if(terms.get("arena").asString!=world) return false
        val radius=terms.get("radius").asDouble
        if(radius !in 1.0..100.0) return false
        val d=Duel(a,b,radius)
        if(!d.inside(a) || !d.inside(b)) return false
        active[a.uniqueId]=d
        active[b.uniqueId]=d
        return true
    }
    @EventHandler(priority=EventPriority.LOWEST,ignoreCancelled=true)
    fun guard(e:EntityDamageByEntityEvent) {
        val target=e.entity as? Player ?: return
        if(target.world.name !in worlds) return
        val source=e.damageSource.causingEntity as? Player ?: return
        if(source===target) return
        val duel=active[target.uniqueId]
        if(duel==null || active[source.uniqueId]!==duel) e.isCancelled=true
        else if(!duel.inside(target)||!duel.inside(source)) {
            clear(target)
            e.isCancelled=true
        }
    }
    fun expire() {
        active.values.distinct().filter { System.nanoTime()>=it.end }.forEach { clear(it.first) }
    }
    @EventHandler fun leave(e:PlayerQuitEvent)=clear(e.player)
    @EventHandler fun death(e:PlayerDeathEvent)=clear(e.entity)
    @EventHandler fun travel(e:PlayerChangedWorldEvent)=clear(e.player)
}

package org.projectcardinal.bridge

import com.google.gson.Gson
import java.nio.file.Files
import java.util.UUID
import java.util.concurrent.CompletableFuture
import net.kyori.adventure.text.Component
import org.bukkit.Location
import org.bukkit.command.CommandSender
import org.bukkit.entity.Player
import org.bukkit.entity.Projectile
import org.bukkit.event.EventHandler
import org.bukkit.event.EventPriority
import org.bukkit.event.Listener
import org.bukkit.event.block.BlockBreakEvent
import org.bukkit.event.block.BlockPlaceEvent
import org.bukkit.event.entity.*
import org.bukkit.event.player.*
import org.bukkit.plugin.java.JavaPlugin
import org.bukkit.inventory.EquipmentSlot
import kotlin.math.roundToInt

class ReplayRecorder(private val plugin:JavaPlugin) : Listener {
    private class Session(val players:List<Player>,val limit:Int) {
        val tape=ReplayTape(players.size)
        val origin=players.first().location
        val cuts=mutableSetOf<UUID>()
        val drops=mutableMapOf<UUID,Int>()
        fun position(l:Location):List<Int> = listOf(l.x-origin.x,l.y-origin.y,l.z-origin.z).map {
            (it*1000).roundToInt()
        }
    }

    private val consent=mutableMapOf<UUID,Long>()
    private var session:Session?=null
    private var writer:CompletableFuture<Void>?=null
    private var review:ReviewRecorder?=null

    fun register() {
        if(plugin.config.getBoolean("review.enabled",false)) {
            review=ReviewRecorder(plugin).also { it.register() }
        }
        plugin.server.pluginManager.registerEvents(this,plugin)
        plugin.server.getScheduler().runTaskTimer(plugin,Runnable { tick() },1,1)
    }

    fun command(sender:CommandSender,args:Array<String>):Boolean {
        fun reply(text:String):Boolean { sender.sendMessage(Component.text(text));return true }
        val active=session
        when(args.firstOrNull()) {
            "flag","status" -> return review?.command(sender,args) ?: reply("Staff review is disabled.")
            "allow" -> {
                if(sender !is Player) return false
                consent[sender.uniqueId]=System.nanoTime()
                return reply("One replay allowed for 2 minutes. Records relative movement, gear, HP and actions. Use /cardinalreplay stop to withdraw.")
            }
            "stop" -> {
                if(sender is Player) consent.remove(sender.uniqueId)
                if(active!=null && (sender in active.players || sender.hasPermission("cardinal.replay.record"))) {
                    // Include changes since the scheduler ran without inventing an extra tick.
                    snapshot(active,active.tape.duration)
                    finish()
                }
                return reply("Replay permission withdrawn or recording stopped.")
            }
            "start" -> {
                if(!sender.hasPermission("cardinal.replay.record")) return reply("Operator permission required.")
                if(active!=null || writer?.isDone==false) return reply("A replay is active or saving.")
                if(args.size !in 3..10) return false
                val seconds=args[1].toIntOrNull()?.takeIf { it in 1..180 } ?: return false
                val players=args.drop(2).map { plugin.server.getPlayerExact(it) ?: return reply("Player unavailable.") }
                if(players.distinct().size!=players.size || players.any { it.world!=players.first().world || it.isDead })
                    return reply("Choose distinct living players in one world.")
                val now=System.nanoTime()
                if(players.any { p -> consent[p.uniqueId]?.let { now-it in 0L..120_000_000_000L }!=true })
                    return reply("Every participant must run /cardinalreplay allow first.")
                val next=Session(players,seconds*20)
                if(!snapshot(next,0)) return reply("Participants too far apart.")
                session=next
                players.forEach {
                    consent.remove(it.uniqueId)
                    it.sendMessage(Component.text("Recording for up to "+seconds+"s. /cardinalreplay stop ends capture."))
                }
                return reply("Replay started.")
            }
            else -> return false
        }
    }

    private fun snapshot(s:Session,t:Int):Boolean {
        val poses=s.players.map { p ->
            if(!p.isOnline || p.world!=s.origin.world) return false
            val l=p.location
            val pos=s.position(l)
            if(pos.any { it !in -100000000..100000000 }) return false
            val health=(p.health*100).roundToInt().coerceIn(0,100000000)
            val cap=(p.getAttribute(org.bukkit.attribute.Attribute.MAX_HEALTH)?.value ?: 20.0)
            Sample(t,pos,((l.yaw%360+540)%360*10-1800).roundToInt(),
                (l.pitch*10).roundToInt().coerceIn(-900,900),health,
                maxOf(1,health,(cap*100).roundToInt().coerceAtMost(100000000)),
                p.inventory.itemInMainHand.type.name.lowercase().take(64),
                (if(p.isSneaking)1 else 0) + (if(p.isSprinting)2 else 0) + (if(p.isBlocking)4 else 0),
                s.cuts.remove(p.uniqueId))
        }
        poses.forEachIndexed { i,p -> s.tape.sample(i,p) }
        return true
    }
    private fun tick() {
        val s=session ?: return
        val t=s.tape.duration+1
        if(!snapshot(s,t) || t>=s.limit) finish()
    }
    private fun record(p:Player,kind:String,target:Player?=null,detail:String="",amount:Int=0,where:Location?=null) {
        if(kind!="hit" && kind!="drop" && kind!="pickup" && kind!="hand_off")
            review?.action(p,kind,detail,amount,where)
        val s=session ?: return
        val i=s.players.indexOf(p)
        if(i<0 || p.world!=s.origin.world) return
        val j=target?.let { s.players.indexOf(it) }
        if(j==-1) return
        val at=where?.let { s.position(it) }
        if(at?.any { it !in -100000000..100000000 }==true) return
        if(!s.tape.observe(Observation(s.tape.duration,i,kind,j,at,detail.lowercase().take(64),amount.coerceIn(0,100000000)))) finish()
    }

    fun approved(p:Player) = record(p,"selection")
    fun chart(p:Player) = record(p,"map_claim")

    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun swing(e:io.papermc.paper.event.player.PlayerArmSwingEvent) = record(e.player,"swing")
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun hit(e:EntityDamageByEntityEvent) {
        val victim=e.entity as? Player ?: return
        val source=e.damager as? Player ?: (e.damager as? Projectile)?.shooter as? Player ?: return
        review?.let {
            val amount=(e.finalDamage*100).roundToInt()
            it.action(source,"strike",e.cause.name,amount,victim.location)
            it.action(victim,"damage",e.cause.name,amount,source.location)
        }
        record(source,"hit",victim,e.cause.name,(e.finalDamage*100).roundToInt())
    }
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun heal(e:EntityRegainHealthEvent) {
        record(e.entity as? Player ?: return,"heal",detail=e.regainReason.name,amount=(e.amount*100).roundToInt())
    }
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun use(e:PlayerInteractEvent) {
        if(e.hand==EquipmentSlot.HAND && e.action.isRightClick)
            record(e.player,"use",detail=e.item?.type?.name?:"air",where=e.clickedBlock?.location)
    }
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun interact(e:PlayerInteractEntityEvent) {
        if(e.hand==EquipmentSlot.HAND) record(e.player,"interact",e.rightClicked as? Player ?: return)
    }
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun place(e:BlockPlaceEvent) = record(e.player,"place",detail=e.block.type.name,where=e.block.location)
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun destroy(e:BlockBreakEvent) = record(e.player,"break",detail=e.block.type.name,where=e.block.location)
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun drop(e:PlayerDropItemEvent) {
        review?.let {
            val item=e.itemDrop.itemStack
            it.action(e.player,"drop",item.type.name,item.amount,null)
        }
        val s=session ?: return
        val i=s.players.indexOf(e.player)
        if(i<0) return
        val item=e.itemDrop
        record(e.player,"drop",detail=item.itemStack.type.name,amount=item.itemStack.amount,where=item.location)
        s.drops[item.uniqueId]=i
    }
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun pickup(e:EntityPickupItemEvent) {
        if(review!=null && e.entity is Player) {
            val item=e.item.itemStack
            review?.action(e.entity as Player,"pickup",item.type.name,item.amount-e.remaining,null)
        }
        val s=session ?: return
        val source=s.drops[e.item.uniqueId]
        if(e.remaining==0) s.drops.remove(e.item.uniqueId)
        val receiver=e.entity as? Player ?: return
        val item=e.item.itemStack
        // A matching dropped entity is evidence of a hand-off, never proof of a sale.
        if(source!=null && s.players[source]!=receiver)
            record(s.players[source],"hand_off",receiver,item.type.name,item.amount-e.remaining,e.item.location)
        else record(receiver,"pickup",detail=item.type.name,amount=item.amount-e.remaining,where=e.item.location)
    }
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun death(e:PlayerDeathEvent) = record(e.entity,"defeat")
    @EventHandler(priority=EventPriority.MONITOR)
    fun respawn(e:PlayerRespawnEvent) {
        if(session?.players?.contains(e.player)==true) session?.cuts?.add(e.player.uniqueId)
        record(e.player,"respawn")
    }
    @EventHandler(priority=EventPriority.MONITOR,ignoreCancelled=true)
    fun warp(e:PlayerTeleportEvent) {
        if(session?.players?.contains(e.player)==true) session?.cuts?.add(e.player.uniqueId)
        record(e.player,"teleport")
    }
    @EventHandler fun changed(e:PlayerChangedWorldEvent) { if(session?.players?.contains(e.player)==true) finish() }
    @EventHandler fun left(e:PlayerQuitEvent) {
        consent.remove(e.player.uniqueId)
        if(session?.players?.contains(e.player)==true) finish()
    }

    private fun finish() {
        val s=session ?: return
        session=null
        val folder=plugin.dataFolder.toPath().resolve("replays")
        val data=s.tape
        val name="capture-"+UUID.randomUUID()
        writer=CompletableFuture.runAsync {
            Files.createDirectories(folder)
            val tmp=folder.resolve(name+".part")
            Files.newBufferedWriter(tmp,java.nio.file.StandardOpenOption.CREATE_NEW).use { Gson().toJson(data,it) }
            Files.move(tmp,folder.resolve(name+".json"))
            plugin.logger.info("Replay saved: "+name+".json")
        }.whenComplete { _,failure -> if(failure!=null) plugin.logger.severe("Replay save failed: "+name) }
        s.players.filter { it.isOnline }.forEach { it.sendMessage(Component.text("Recording ended.")) }
    }
    fun shutdown() { review?.shutdown(); finish(); runCatching { writer?.join() }; consent.clear() }
}

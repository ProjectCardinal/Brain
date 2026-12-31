package org.projectcardinal.bridge

import net.kyori.adventure.text.Component
import org.bukkit.Location
import org.bukkit.attribute.Attribute
import org.bukkit.command.CommandSender
import org.bukkit.entity.Player
import org.bukkit.event.EventHandler
import org.bukkit.event.EventPriority
import org.bukkit.event.Listener
import org.bukkit.event.player.*
import org.bukkit.plugin.java.JavaPlugin
import java.util.UUID
import kotlin.math.roundToInt

/** Opt-in server policy for administrative review, independent of player-made replays. */
internal class ReviewRecorder(private val plugin:JavaPlugin) : Listener {
    private class Entry(val player:Player,val phase:Int) {
        val location=Location(null,0.0,0.0,0.0)
        var buffer=ReviewWindow()
        var lastFlag=-1200L
    }
    private val participants=LinkedHashMap<UUID,Entry>()
    private val writer=ReviewWriter(plugin.dataFolder.toPath().resolve("reviews")) { plugin.logger.info(it) }
    private val reasons=setOf("combat","movement","interaction","other")
    private var tick=0L
    private val cohorts=IntArray(ReviewWindow.STRIDE)
    private var skipped=0L
    private var rejected=0L
    private var lastFlag=-20L

    fun register() {
        writer.start()
        plugin.server.pluginManager.registerEvents(this,plugin)
        plugin.server.onlinePlayers.forEach { join(it) }
        plugin.server.getScheduler().runTaskTimer(plugin,Runnable { advance() },1,1)
    }
    private fun join(p:Player) {
        p.sendMessage(Component.text("Moderation review enabled. Recent movement, HP, equipment and actions are buffered. Staff can save a short clip."))
        if(participants.size>=ReviewWindow.SUBJECTS) { skipped++; return }
        // Balance after departures too. At most 32 scheduled history captures in each cohort.
        val phase=cohorts.indices.minBy { cohorts[it] }
        cohorts[phase]++
        val entry=Entry(p,phase)
        participants[p.uniqueId]=entry
        capture(entry,System.nanoTime())
    }
    private fun capture(entry:Entry,now:Long) {
        val p=entry.player
        val loc=p.getLocation(entry.location) ?: p.location
        val hp=(p.health*100).roundToInt().coerceIn(0,100000000)
        val cap=((p.getAttribute(Attribute.MAX_HEALTH)?.value ?: 20.0)*100).roundToInt()
        entry.buffer.sample(tick,now,loc.x,loc.y,loc.z,((loc.yaw%360+540)%360*10-1800).roundToInt(),
            (loc.pitch*10).roundToInt().coerceIn(-900,900),hp,cap.coerceIn(maxOf(1,hp),100000000),
            (if(p.isSneaking)1 else 0) + (if(p.isSprinting)2 else 0) + (if(p.isBlocking)4 else 0),
            p.inventory.itemInMainHand.type.name,
            p.isFlying || p.isInsideVehicle || p.isGliding || p.isSwimming || p.isRiptiding)
    }

    private fun advance() {
        tick++
        val now=System.nanoTime()
        for(entry in participants.values) {
            val window=entry.buffer
            if(!window.flagged && tick%ReviewWindow.STRIDE!=entry.phase.toLong()) continue
            capture(entry,now)
            if(window.flagged && tick-window.flaggedAt>=ReviewWindow.AFTER) {
                writer.submit(window,"complete")
                entry.buffer=ReviewWindow()
                capture(entry,now)
            }
        }
    }

    fun action(p:Player,kind:String,detail:String,amount:Int,at:Location?) {
        val entry=participants[p.uniqueId] ?: return
        if(at!=null && at.world!=p.world) return
        if(kind=="teleport" || kind=="respawn") entry.buffer.cut()
        entry.buffer.event(tick,kind,detail,amount,at?.x ?: Double.NaN,at?.y ?: 0.0,at?.z ?: 0.0)
    }

    fun command(sender:CommandSender,args:Array<String>):Boolean {
        fun reply(message:String):Boolean { sender.sendMessage(Component.text(message)); return true }
        if(!sender.hasPermission("cardinal.replay.review")) return reply("Review permission required.")
        if(args.size==1 && args[0]=="status")
            return reply("Covered="+participants.size+" skippedJoins="+skipped+" declined="+rejected+" "+writer.status())
        if(args.size!=3 || args[0]!="flag" || args[2] !in reasons) return false
        val player=plugin.server.getPlayerExact(args[1]) ?: return reply("Player unavailable.")
        val entry=participants[player.uniqueId] ?: return reply("No coverage for this session. Check /cardinalreplay status.")
        if(entry.buffer.flagged) return reply("Already recording "+entry.buffer.caseId)
        if(tick-entry.lastFlag<1200 || tick-lastFlag<20) return reply("Flag cooldown active.")
        if(!writer.reserve()) { rejected++;return reply("Flag declined. "+writer.status()) }
        lastFlag=tick
        entry.lastFlag=tick
        val id=UUID.randomUUID().toString()
        capture(entry,System.nanoTime())
        entry.buffer.flag(tick,id,args[2],player.ping,System.currentTimeMillis())
        return reply("Flag accepted. Keep this case ID with the private staff report: "+id)
    }

    @EventHandler(priority=EventPriority.MONITOR)
    fun onJoin(e:PlayerJoinEvent)=join(e.player)
    private fun close(p:Player,reason:String) {
        val entry=participants.remove(p.uniqueId) ?: return
        cohorts[entry.phase]--
        if(entry.buffer.flagged) writer.submit(entry.buffer,reason)
    }
    @EventHandler fun onQuit(e:PlayerQuitEvent) = close(e.player,"disconnect")
    @EventHandler fun onWorld(e:PlayerChangedWorldEvent) {
        close(e.player,"world_change")
        join(e.player)
    }

    fun shutdown() {
        for(entry in participants.values) if(entry.buffer.flagged) writer.submit(entry.buffer,"shutdown")
        participants.clear()
        writer.shutdown()
    }
}

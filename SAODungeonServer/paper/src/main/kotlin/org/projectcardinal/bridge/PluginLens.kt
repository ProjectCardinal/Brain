package org.projectcardinal.bridge

import org.bukkit.event.*
import org.bukkit.event.server.PluginDisableEvent
import org.bukkit.event.server.PluginEnableEvent
import org.bukkit.plugin.Plugin
import org.bukkit.plugin.java.JavaPlugin
import org.bukkit.command.ConsoleCommandSender
import org.bukkit.command.CommandSender
import java.util.concurrent.TimeUnit

/** Opt-in developer diagnostics. Never invoke, reload or disable other plugins. */
class PluginLens(private val owner:JavaPlugin, started:Long):Listener {
    private val history=ArrayDeque<String>()
    private val server get()=owner.server
    private fun record(text:String) {
        if(history.size>=64) history.removeFirst()
        history.addLast(text)
        owner.logger.info(text)
    }
    /** Participating plugins can bracket their own onEnable callback, including repeat enables. */
    private val starts=mutableMapOf<Plugin,Long>()
    fun begin(p:Plugin) {
        check(server.isPrimaryThread)
        starts[p]=System.nanoTime()
    }
    fun end(p:Plugin) {
        check(server.isPrimaryThread)
        val since=starts.remove(p) ?: return
        record("Enable ${TimeUnit.NANOSECONDS.toMicros(System.nanoTime()-since)} us  "+counts(p))
    }
    init {
        server.pluginManager.registerEvents(this,owner)
        record("Bridge enable ${TimeUnit.NANOSECONDS.toMicros(System.nanoTime()-started)} us")
    }
    private fun counts(p:Plugin):String {
        val tasks=server.scheduler.pendingTasks.count { it.owner===p }
        val workers=server.scheduler.activeWorkers.count { it.owner===p }
        val services=server.servicesManager.getRegistrations(p).size
        val listeners=HandlerList.getRegisteredListeners(p).size
        return "${p.name}  pending $tasks  workers $workers  services $services  listeners $listeners"
    }
    @EventHandler fun enabled(e:PluginEnableEvent) { record("Enabled "+counts(e.plugin)) }
    @EventHandler fun disabled(e:PluginDisableEvent) {
        val p=e.plugin
        starts.remove(p)
        record("Stopping "+counts(p))
        if(p!==owner && owner.isEnabled) server.scheduler.runTask(owner,Runnable {
            if(!p.isEnabled) record("After shutdown "+counts(p))
        })
    }
    fun show(sender:CommandSender,args:Array<String>):Boolean {
        if(sender !is ConsoleCommandSender) return true
        if(args.isEmpty()) {
            history.forEach { sender.sendMessage(it) }
            server.pluginManager.plugins.forEach { sender.sendMessage(counts(it)) }
            return true
        }
        val p=server.pluginManager.getPlugin(args[0]) ?: return false
        sender.sendMessage(counts(p))
        for(r in server.servicesManager.getRegistrations(p)) {
            sender.sendMessage("Service ${r.service.name} via ${r.provider.javaClass.name} at ${r.priority}")
        }
        for(name in p.pluginMeta.pluginDependencies + p.pluginMeta.pluginSoftDependencies) {
            sender.sendMessage("Dependency $name  "+(server.pluginManager.getPlugin(name)?.pluginMeta?.version ?: "absent"))
        }
        HandlerList.getRegisteredListeners(p).map { it.listener.javaClass }.distinct().forEach { clazz ->
            try {
                clazz.declaredMethods.filter { it.isAnnotationPresent(EventHandler::class.java) }.forEach {
                    sender.sendMessage("Listener ${clazz.name}.${it.name}(${it.parameterTypes.joinToString { a->a.name }})")
                }
            } catch (_:LinkageError) { sender.sendMessage("Unavailable listener type on ${clazz.name}") }
        }
        return true
    }
}

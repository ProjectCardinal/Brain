package org.projectcardinal.bridge

import com.google.gson.Gson
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption
import java.util.concurrent.*
import java.util.concurrent.atomic.AtomicInteger

/** One bounded disk lane. Reservations cover active tails AND work waiting for the disk. */
internal class ReviewWriter(private val dir:Path,private val notify:(String)->Unit) {
    companion object {
        const val MAX_FILES=128
        const val MAX_SIZE=256*1024
    }
    private val executor=ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,
        ArrayBlockingQueue(ReviewWindow.JOBS),ThreadFactory { job ->
            Thread(job,"Cardinal-review-save").apply { isDaemon=true }
        })
    private val slots=Semaphore(ReviewWindow.JOBS)
    private val free=AtomicInteger(0)
    private val errors=AtomicInteger()
    private val saved=AtomicInteger()
    @Volatile var state="starting"
        private set

    fun start() {
        executor.execute {
            try {
                Files.createDirectories(dir)
                var used=0
                Files.newDirectoryStream(dir).use { entries ->
                    for(entry in entries) {
                        // A dedicated spool. Count incomplete files too. Stop early on an oversized directory.
                        if(++used>=MAX_FILES) break
                    }
                }
                free.set(MAX_FILES-used)
                state="ready"
            } catch(_:Exception) {
                state="unavailable"
                notify("Review spool unavailable. Check directory permissions.")
            }
        }
    }

    fun reserve():Boolean {
        if(state!="ready" || free.get()<=0 || !slots.tryAcquire()) return false
        free.decrementAndGet()
        return true
    }
    fun status()="writer=$state available=${free.get()} busy=${ReviewWindow.JOBS-slots.availablePermits()} saved=${saved.get()} errors=${errors.get()}"

    fun submit(window:ReviewWindow,ending:String) {
        executor.execute {
            try {
                val bytes=Gson().toJson(window.freeze(ending)).toByteArray()
                require(bytes.size<=MAX_SIZE)
                val name="flag-"+window.caseId
                val tmp=dir.resolve(name+".part")
                Files.write(tmp,bytes,StandardOpenOption.CREATE_NEW)
                Files.move(tmp,dir.resolve(name+".json"))
                saved.incrementAndGet()
                notify("Review saved "+name+".json")
            } catch(_:IllegalArgumentException) {
                // For example, a teleport beyond the relative-coordinate range. No file was created.
                errors.incrementAndGet()
                free.incrementAndGet()
                notify("Review outside format limits "+window.caseId+". No clip saved.")
            } catch(_:Exception) {
                errors.incrementAndGet()
                // Stop admission after a failed write instead of retrying on every tick.
                state="unavailable"
                notify("Review save failed for "+window.caseId+". Inspect spool before restart.")
            } finally { slots.release() }
        }
    }

    fun shutdown() {
        executor.shutdown()
        if(!executor.awaitTermination(2,TimeUnit.SECONDS)) notify("Review writer still draining on shutdown.")
    }
}

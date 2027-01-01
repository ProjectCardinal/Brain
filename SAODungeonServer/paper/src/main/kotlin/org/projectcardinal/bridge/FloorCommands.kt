package org.projectcardinal.bridge

import org.projectcardinal.protocol.FloorRules

/** Passing null to the audience check means a broadcast. A target may be a selector. */
internal object FloorCommands {
    private val exits=setOf("spawn","stuck","help")
    private val words=Regex("\\s+")
    fun deny(message:String,access:FloorRules,restrictedViewer:(String?)->Boolean):Boolean {
        val args=message.drop(1).trim().split(words,limit=3)
        val raw=args.first().lowercase()
        if(!access.chat || !access.social)
            return args.size!=1 || raw !in exits
        return when(raw.substringAfterLast(':')) {
            "msg","tell","w","whisper" -> args.getOrNull(1)?.let { restrictedViewer(it) }?:false
            "me","teammsg","tm" -> restrictedViewer(null)
            else -> false
        }
    }
    fun addressed(target:String?,name:String,uuid:String)=target==null || target.startsWith("@") ||
        name.equals(target,true) || uuid.equals(target,true)
}

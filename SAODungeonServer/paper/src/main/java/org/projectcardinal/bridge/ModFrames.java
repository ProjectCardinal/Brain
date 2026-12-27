package org.projectcardinal.bridge;

import com.google.gson.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

/** One collector per connection. Brain validates the metadata before allowing play. */
final class ModFrames {
    private int total, index, size;
    private final JsonArray mods = new JsonArray();

    JsonArray append(byte[] data) throws Exception {
        size += data.length;
        if (data.length<7 || data.length>30_000 || size>900_000) throw new IllegalArgumentException();
        var in = ByteBuffer.wrap(data);
        if (in.get()!=1 || in.getShort()!=index) throw new IllegalArgumentException();
        int count=in.getShort();
        if (count<=0 || count>128 || index>=count || index>0 && total!=count) throw new IllegalArgumentException();
        total=count;
        var json=StandardCharsets.UTF_8.newDecoder().decode(in).toString();
        var entries=JsonParser.parseString(json).getAsJsonArray();
        if (entries.size()<1 || entries.size()>16 || index+1<count && entries.size()!=16) throw new IllegalArgumentException();
        mods.addAll(entries);
        return ++index==total ? mods : null;
    }
}

package org.projectcardinal.bridge;

import com.google.gson.*;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** Blocking operations belong only on a configuration or worker thread. */
final class CardinalHttp {
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final AtomicLong last = new AtomicLong();
    private final SecretKeySpec secret;
    private final URI endpoint;
    final String node;
    static final Gson JSON = new GsonBuilder().disableHtmlEscaping().create();

    CardinalHttp(String base, String node, String key) {
        if (key == null || key.isBlank() || !Set.of("main","dungeon").contains(node))
            throw new IllegalArgumentException("Configure node and CARDINAL_SHARED_SECRET");
        this.node = node;
        this.endpoint = URI.create(base);
        this.secret = new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8),"HmacSHA256");
    }

    JsonObject call(String route, Object data) throws Exception {
        String body = data == null ? "" : JSON.toJson(Map.of("data",data));
        long time = last.updateAndGet(prev -> Math.max(prev+1,System.currentTimeMillis()));
        var mac = Mac.getInstance("HmacSHA256");
        mac.init(secret);
        String sig = HexFormat.of().formatHex(mac.doFinal((time+"."+node+"."+body).getBytes(StandardCharsets.UTF_8)));
        var req = HttpRequest.newBuilder(endpoint.resolve(route)).timeout(Duration.ofSeconds(5))
            .header("x-cardinal-node",node).header("x-cardinal-timestamp",Long.toString(time))
            .header("x-cardinal-signature",sig).header("Content-Type","application/json");
        if (data != null) req.POST(HttpRequest.BodyPublishers.ofString(body));
        var res = http.send(req.build(),HttpResponse.BodyHandlers.ofString());
        if (res.statusCode()==404 && route.startsWith("/players/") && data==null) return null;
        if (res.statusCode()/100 != 2) throw new java.io.IOException(route+" HTTP "+res.statusCode());
        return JsonParser.parseString(res.body()).getAsJsonObject();
    }

    static String nonce(byte[] bytes) {
        if (bytes.length!=33 || bytes[0]!=2) throw new IllegalArgumentException("Expected link v2");
        return HexFormat.of().formatHex(bytes,1,33);
    }

    static byte[] packet(byte version, String base64, int length) {
        byte[] raw = Base64.getDecoder().decode(base64);
        if (raw.length!=length) throw new IllegalArgumentException("Unexpected identity or proof length");
        var out = new byte[length+(length==44 ? 2:1)];
        out[0]=version;
        if (length==44) out[1]=7;
        System.arraycopy(raw,0,out,out.length-length,length);
        return out;
    }
}

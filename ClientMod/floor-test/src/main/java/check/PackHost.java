package check;

import com.sun.net.httpserver.*;
import java.net.InetSocketAddress;
import java.nio.file.*;
import java.security.*;
import java.util.HexFormat;
import javax.net.ssl.*;

/** Temporary loopback-only fixture. Its certificate is trusted only by the test JVM. */
final class PackHost implements AutoCloseable {
    final HttpsServer host;
    final String url, hash;
    PackHost() throws Exception {
        char[] password="floorcheck".toCharArray();
        var store=KeyStore.getInstance("PKCS12");
        try (var stream=Files.newInputStream(Path.of("../build/floor-test.p12"))) {store.load(stream,password);}
        var km=KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        km.init(store,password);
        var context=SSLContext.getInstance("TLS");
        context.init(km.getKeyManagers(),null,null);
        host=HttpsServer.create(new InetSocketAddress("127.0.0.1",0),0);
        host.setHttpsConfigurator(new HttpsConfigurator(context));
        var pack=Files.readAllBytes(Path.of("../build/floor99.zip"));
        hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-1").digest(pack));
        url="https://127.0.0.1:"+host.getAddress().getPort()+"/pack.zip";
        host.createContext("/pack.zip", exchange->{
            try (exchange) {
                exchange.sendResponseHeaders(200,pack.length);
                exchange.getResponseBody().write(pack);
                System.out.println("FLOORCHECK HTTPS served "+pack.length+" bytes");
            }
        });
        host.start();
    }
    public void close() {host.stop(0);}
}

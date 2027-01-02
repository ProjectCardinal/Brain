package org.projectcardinal.bridge;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import static org.junit.jupiter.api.Assertions.*;

class BridgeTest {
    @Test void preflightCoversIntermediateAndNegativeChunks() {
        var stage=com.google.gson.JsonParser.parseString("""
            {"camera":[{"at":[-1,5,0]},{"at":[33,6,0]},{"at":[33,5,-2]}]}
            """).getAsJsonObject();
        assertEquals(Set.of(4294967295L,0L,1L,2L,(-1L<<32)|2L),CameraPath.chunks(stage));
        stage.getAsJsonArray("camera").add(com.google.gson.JsonParser.parseString("{\"at\":[100000,0,0]}"));
        assertThrows(IllegalArgumentException.class,()->CameraPath.chunks(stage));
    }
    private byte[] report() {
        byte[] body="[{\"id\":\"neuron\",\"name\":\"Neuron\",\"version\":\"26.4\"}]".getBytes(StandardCharsets.UTF_8);
        return ByteBuffer.allocate(body.length+5).put((byte)1).putShort((short)0).putShort((short)1).put(body).array();
    }

    @Test void backendUnavailable() throws Exception {
        int port;
        try (var socket=new java.net.ServerSocket(0,1,java.net.InetAddress.getByName("127.0.0.1"))) {
            port=socket.getLocalPort();
        }
        try (var offline=new CardinalHttp("http://127.0.0.1:"+port,"main",UUID.randomUUID().toString())) {
            assertThrows(java.io.IOException.class,()->LinkSession.identity(offline));
        }
    }

    @Test void typedActionsOnly() {
        assertInstanceOf(Intent.Action.class,Intent.decode("{\"revision\":2,\"action\":\"examine\"}".getBytes()));
        assertInstanceOf(Intent.Upgrade.class,Intent.decode("{\"upgrade\":{\"id\":\"agility\",\"sequence\":1,\"node\":2}}".getBytes()));
        for (String invalid: List.of("{}", "{\"revision\":1,\"action\":\"x\",\"uuid\":\"fake\"}",
                "{\"revision\":1.5,\"action\":\"x\"}", "{\"revision\":1,\"action\":\"x\",\"role\":9}"))
            assertThrows(RuntimeException.class, ()->Intent.decode(invalid.getBytes()));
        assertThrows(IllegalArgumentException.class,()->new CardinalHttp("http://remote.invalid","main","a".repeat(32)));
        assertThrows(IllegalArgumentException.class,()->CardinalHttp.nonce(new byte[33]));
    }

    @Test void velocityConnectFrame() throws Exception {
        for (var target : List.of("main","dungeon")) {
            var input = new java.io.DataInputStream(new java.io.ByteArrayInputStream(ProxySwitch.encode(target)));
            assertEquals("Connect",input.readUTF());
            assertEquals(target,input.readUTF());
            assertEquals(-1,input.read());
        }
        assertThrows(IllegalArgumentException.class,()->ProxySwitch.encode("other"));
    }

    @Test void orderedFramesOnly() throws Exception {
        var receiver=new ModFrames();
        assertEquals(1,receiver.append(report()).size());
        assertThrows(IllegalArgumentException.class,()->receiver.append(report()));
        var bad=report();
        bad[2]=1;
        assertThrows(IllegalArgumentException.class,()->new ModFrames().append(bad));
    }

    @Test @Timeout(25) void signedCallsAndInventory(@org.junit.jupiter.api.io.TempDir java.nio.file.Path stamps) throws Exception {
        var node=new ProcessBuilder("node","src/test/node/brain.cjs").redirectError(ProcessBuilder.Redirect.INHERIT).start();
        try {
            var init=node.inputReader().readLine().split(" ");
            var api=new CardinalHttp(init[0],"main",init[1]);
            String route="/internal/neuron/";
            var identity=api.call(route+"identity",null);
            var hello=CardinalHttp.packet((byte)2,identity.get("publicKey").getAsString(),44);
            assertEquals(46,hello.length);
            var uuid=UUID.randomUUID();
            var admit=api.call(route+"admit",Map.of("uuid",uuid,"username","BridgeTest"));
            var lease=admit.get("lease").getAsString();
            var challenge=new byte[33];
            new java.security.SecureRandom().nextBytes(challenge);
            challenge[0]=2;
            var nonce=CardinalHttp.nonce(challenge);
            var link=api.call(route+"link", Map.of("uuid",uuid,"nonce",nonce,"protocol",2,"version","26.4"),lease);
            assertEquals(65,CardinalHttp.packet((byte)2,link.get("signature").getAsString(),64).length);
            var policy=api.call(route+"mods",Map.of("uuid",uuid,"nonce",nonce,"mods",new ModFrames().append(report())),lease);
            assertTrue(policy.get("allowed").getAsBoolean());
            var stage=api.call(route+"stage",Map.of("uuid",uuid,"nonce",nonce,"definition",Map.of("world","minecraft:overworld")),lease);
            assertEquals(1,stage.get("revision").getAsInt());
            var id=UUID.randomUUID().toString();
            var request=new org.projectcardinal.protocol.LinkWire.PanelRequest("player.profile.open",id);
            var result=api.panel(uuid,nonce,lease,request);
            var profile=com.google.gson.JsonParser.parseString(new String(result,StandardCharsets.UTF_8)).getAsJsonObject();
            assertEquals(id,profile.get("requestId").getAsString());
            assertEquals("BridgeTest",profile.getAsJsonObject("data").get("displayname").getAsString());
            long seq=0;
            for (String weapon : List.of("sword","archery","claymore")) {
                var report=api.call(route+"mastery",Map.of("uuid",uuid,"nonce",nonce,"weapon",weapon,"sequence",++seq),lease);
                assertEquals("projectcardinal:mastery",report.get("channel").getAsString());
                var raw=Base64.getDecoder().decode(report.get("frame").getAsString());
                var trees=com.google.gson.JsonParser.parseString(new String(raw,StandardCharsets.UTF_8))
                    .getAsJsonObject().getAsJsonArray("trees");
                assertEquals(3,trees.size());
                for (int i=0;i<seq;i++) assertEquals(10,trees.get(i).getAsJsonObject().get("xp").getAsInt());
            }
            var plan=api.anchors(1);
            assertEquals(50000,plan.getWorldBorder());
            assertEquals(99,api.anchors(99).getNumber());
            assertThrows(IllegalArgumentException.class,()->api.anchors(101));
            var world=UUID.randomUUID();
            var anchor=plan.getAnchors().getFirst();
            var ledger=new StampLedger(stamps);
            assertThrows(IllegalStateException.class,()->ledger.stamp(world,anchor,()->{throw new IllegalStateException();}));
            assertTrue(new StampLedger(stamps).stamp(world,anchor,()->{}));
            assertFalse(ledger.stamp(world,anchor,()->fail("duplicate")));
            assertTrue(ledger.stamp(UUID.randomUUID(),anchor,()->{}));
            var second=new LinkSession(api,UUID.randomUUID(),"LeaseTest");
            assertEquals(46,second.hello().length);
            assertThrows(IllegalStateException.class,()->second.play("mastery",Map.of()));
            new java.security.SecureRandom().nextBytes(challenge);
            challenge[0]=2;
            assertEquals(65,second.prove(challenge).length);
            assertThrows(IllegalStateException.class,()->second.prove(challenge));
            second.approve(new ModFrames().append(report()));
            second.heartbeat();
            var explorer=Map.of("request",Map.of("v",1,"op","visit"),"position",Map.of("floor",1,"scope","floor","x",0,"z",0));
            assertEquals("Brain HTTP 403",assertThrows(java.io.IOException.class,()->second.play("cartography",explorer)).getMessage());
            var locked=org.projectcardinal.protocol.FloorRules.read(second.play("floor-policy",Map.of("world","backrooms")));
            assertFalse(locked.getAtlas() || locked.getChat() || locked.getPublishing() || locked.getSocial());
            assertEquals("greyscale",locked.getShader());
            assertEquals("Brain HTTP 403",assertThrows(java.io.IOException.class,()->second.play("cartography",explorer)).getMessage());
            var response=second.play("floor-policy",Map.of("world","world","floor",1,"scope","floor","banners",1));
            var guide=new ArrivalGuide(1,response.remove("guide").getAsJsonObject());
            assertEquals("The First Meadows",guide.getEntrance().getTitle());
            var town=guide.sample(0,64,0);
            assertEquals("Town of Beginnings",town.getTitle());
            assertEquals(1,town.getRecommended());
            assertFalse(new String(town.bytes(),StandardCharsets.UTF_8).contains("min"));
            assertFalse(second.heartbeatWithBanners().has("announcements"));
            var restored=org.projectcardinal.protocol.FloorRules.read(response);
            assertTrue(restored.getAtlas() && restored.getChat() && restored.getSocial());
            assertThrows(IllegalArgumentException.class,()->second.play("mastery",Map.of("uuid",uuid)));
            assertTrue(second.play("mastery",Map.of()).has("frame"));
            var chart=second.play("cartography",Map.of("request",Map.of("v",1,"op","publish"),
                "position",Map.of("floor",1,"scope","floor","x",0,"z",0)));
            String token=chart.getAsJsonObject("delivery").get("token").getAsString();
            assertFalse(new String(java.util.Base64.getDecoder().decode(chart.get("frame").getAsString()),
                java.nio.charset.StandardCharsets.UTF_8).contains(token));
            second.play("cartography",Map.of("delivered",token));
            var claim=api.call(route+"cartography",Map.of("uuid",uuid,"nonce",nonce,
                "request",Map.of("v",1,"op","claim"),"receipt",token),lease);
            assertTrue(claim.get("consumed").getAsBoolean());
            second.prepare("dungeon");
            second.cancel();
            second.release();
            assertThrows(IllegalStateException.class,second::heartbeat);
            var release=api.call(route+"release",Map.of("uuid",uuid,"lease",admit.get("lease")));
            assertTrue(release.get("released").getAsBoolean());
            api.close();
        } finally {
            node.getOutputStream().close();
            node.destroy();
        }
    }
}

package org.projectcardinal.bridge;

import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.Executor;

/**
 * One ordered stream per authenticated game connection, shared by main and dungeon nodes.
 * Create after successful mod policy and pack application. Close on disconnect or transfer.
 * The plugin supplies its signed HTTP client and the scheduler for this particular player.
 */
public final class DungeonScenes implements AutoCloseable {
    public static final String CHANNEL = "projectcardinal:scene_v2";
    public static final String ROUTE = "/internal/neuron/scene";

    public record Request(String uuid, String nonce, Map<String, ?> command) {}
    public record Response(String channel, List<String> frames) {}

    @FunctionalInterface public interface SignedPost {
        CompletionStage<Response> post(String route, Request body);
    }

    @FunctionalInterface public interface PlayConnection {
        // Return false if this session is stale, offline or no longer listening on the channel.
        boolean send(String channel, byte[] frame);
    }

    private final String uuid, nonce;
    private final SignedPost api;
    private final Executor playerThread;
    private final PlayConnection connection;
    private volatile boolean closed;
    private boolean requiresSync = true;
    private CompletableFuture<Void> tail = CompletableFuture.completedFuture(null);

    public DungeonScenes(UUID playerId, byte[] challenge, SignedPost api,
                         Executor playerThread, PlayConnection connection) {
        if (challenge.length != 33 || challenge[0] != 2) throw new IllegalArgumentException("Expected link v2");
        uuid = playerId.toString();
        nonce = HexFormat.of().formatHex(challenge, 1, 33);
        this.api = Objects.requireNonNull(api);
        this.playerThread = Objects.requireNonNull(playerThread);
        this.connection = Objects.requireNonNull(connection);
    }

    public CompletionStage<Void> enter(String dungeonId, String instanceId, String dimension) {
        return submit(Map.of("action", "SYNC_SCENE", "dungeonId", dungeonId,
                "instanceId", instanceId, "dimension", dimension));
    }

    public CompletionStage<Void> ambience(String instanceId, String zone, String shader, int ticks) {
        return submit(Map.of("action", "UPDATE_AMBIENCE", "instanceId", instanceId,
                "zone", zone, "shader", shader, "transitionTicks", ticks));
    }

    public CompletionStage<Void> leave(String instanceId) {
        return submit(Map.of("action", "CLEAR_SCENE", "instanceId", instanceId));
    }

    /** Supply immutable nested values. Never call join/get on the game thread. */
    public synchronized CompletionStage<Void> submit(Map<String, ?> command) {
        var snapshot = java.util.Collections.unmodifiableMap(new java.util.HashMap<>(command));
        var action = snapshot.get("action");
        var delivery = tail.thenComposeAsync(ignored -> {
            if (closed) throw new IllegalStateException("Closed scene stream");
            if (requiresSync && !"SYNC_SCENE".equals(action)) throw new IllegalStateException("Sync required");
            return api.post(ROUTE, new Request(uuid, nonce, snapshot));
        }).thenAcceptAsync(response -> {
            if (!CHANNEL.equals(response.channel()) || response.frames().isEmpty() || response.frames().size() > 128)
                throw new IllegalArgumentException("Invalid scene response");
            for (String encoded : response.frames()) {
                byte[] bytes = Base64.getDecoder().decode(encoded);
                if (bytes.length < 8 || bytes.length > 8192 || bytes[0] != 2)
                    throw new IllegalArgumentException("Invalid scene frame");
                if (closed || !connection.send(CHANNEL, bytes)) throw new IllegalStateException("Stale scene stream");
            }
        }, playerThread);
        tail = delivery.handle((ignored, failure) -> {
            requiresSync = failure != null || "CLEAR_SCENE".equals(action);
            return null;
        });
        return delivery.minimalCompletionStage();
    }

    @Override public void close() { closed = true; }
}

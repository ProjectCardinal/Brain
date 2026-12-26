package org.projectcardinal.neuron;

import org.projectcardinal.neuron.mixin.ServerAccess;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.networking.v1.ClientConfigurationConnectionEvents;
import net.fabricmc.fabric.api.client.networking.v1.ClientConfigurationNetworking;
import net.fabricmc.fabric.api.networking.v1.PayloadTypeRegistry;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.chat.Component;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.Identifier;

public final class Neuron implements ClientModInitializer {
    // Configuration only. One version byte, then 0 (start), 32 (challenge) or 64 (proof) bytes.
    record Frame(byte[] body) implements CustomPacketPayload {
        static final Type<Frame> TYPE = new Type<>(Identifier.fromNamespaceAndPath("projectcardinal", "link"));
        static final StreamCodec<FriendlyByteBuf, Frame> CODEC = StreamCodec.of(
                (buf, frame) -> buf.writeByte(1).writeBytes(frame.body), buf -> {
                    if (buf.readUnsignedByte() != 1 || (buf.readableBytes() != 0 && buf.readableBytes() != 64)) {
                        throw new IllegalArgumentException("Invalid Neuron link frame");
                    }
                    byte[] body = new byte[buf.readableBytes()];
                    buf.readBytes(body);
                    return new Frame(body);
                });

        @Override public Type<Frame> type() { return TYPE; }
    }

    @Override
    public void onInitializeClient() {
        PayloadTypeRegistry.clientboundConfiguration().register(Frame.TYPE, Frame.CODEC);
        PayloadTypeRegistry.serverboundConfiguration().register(Frame.TYPE, Frame.CODEC);
        ClientConfigurationConnectionEvents.INIT.register((listener, client) -> {
            if (((ServerAccess) listener).neuron$server() instanceof Gateway server) {
                server.link = new Link(server.entry.key(), client.getUser().getProfileId());
            }
        });
        ClientConfigurationNetworking.registerGlobalReceiver(Frame.TYPE, (frame, context) -> {
            if (((ServerAccess) context.packetListener()).neuron$server() instanceof Gateway server) {
                Link link = server.link;
                if (link != null && frame.body.length == 0) {
                    try {
                        context.responseSender().sendPacket(new Frame(link.begin()));
                        return;
                    } catch (IllegalStateException invalid) {
                        // Duplicate or expired request. Close the connection below.
                    }
                } else if (link != null && link.accept(frame.body)) {
                    return;
                }
            }
            context.responseSender().disconnect(Component.literal("ProjectCardinal link verification failed."));
        });
    }
}

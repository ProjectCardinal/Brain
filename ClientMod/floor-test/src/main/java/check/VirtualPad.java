package check;

import org.lwjgl.sdl.*;
import org.lwjgl.system.MemoryStack;
import org.lwjgl.system.MemoryUtil;
import static org.lwjgl.sdl.SDLJoystick.*;
import static org.lwjgl.sdl.SDLGamepad.*;
import static org.lwjgl.sdl.SDLInit.*;

/** SDL virtual device. Captures the actual bytes sent by the client without a USB controller. */
final class VirtualPad implements AutoCloseable {
    final int id;
    final long joystick;
    volatile boolean force, reset, led, rumble, leftOnly;
    final SDL_VirtualJoystickDescSendEffectCallback effect = SDL_VirtualJoystickDescSendEffectCallback.create((_,data,size)->{
        var bytes=MemoryUtil.memByteBuffer(data,size);
        if(size==47 && bytes.get(0)==12) {
            if(bytes.get(10)==1 && bytes.get(12)!=0) force=true;
            if(bytes.get(21)==1 && bytes.get(23)!=0 && bytes.get(10)==5) leftOnly=true;
            if(force && bytes.get(10)==5 && bytes.get(21)==5) reset=true;
        }
        return true;
    });
    final SDL_VirtualJoystickDescRumbleCallback vibration = SDL_VirtualJoystickDescRumbleCallback.create((_,a,b)->{
        if(a!=0 || b!=0) rumble=true;
        return true;
    });
    final SDL_VirtualJoystickDescSetLEDCallback light = SDL_VirtualJoystickDescSetLEDCallback.create((_,r,g,b)->{
        if(r!=0 || g!=0 || b!=0) led=true;
        return true;
    });

    VirtualPad() {
        // Only this disposable test process injects virtual input while the window is unfocused.
        SDLHints.SDL_SetHint(SDLHints.SDL_HINT_JOYSTICK_ALLOW_BACKGROUND_EVENTS,"1");
        if(!SDL_InitSubSystem(SDL_INIT_GAMEPAD)) throw new AssertionError("SDL gamepad unavailable");
        try(var stack=MemoryStack.stackPush()) {
            var d=SDL_VirtualJoystickDesc.calloc(stack);
            SDL_INIT_INTERFACE(d);
            d.type((short)SDL_JOYSTICK_TYPE_GAMEPAD).vendor_id((short)0x054c).product_id((short)0x0ce6)
                .name(stack.UTF8("DualSense Wireless Controller"))
                .naxes((short)6).nbuttons((short)21).button_mask(0x1fffff).axis_mask(63)
                .SendEffect(effect).SetLED(light).Rumble(vibration);
            id=SDL_AttachVirtualJoystick(d);
            joystick=SDL_OpenJoystick(id);
        }
        if(id==0 || joystick==0) throw new AssertionError("Virtual pad unavailable");
        SDL_SetJoystickVirtualAxis(joystick,SDL_GAMEPAD_AXIS_LEFT_TRIGGER,Short.MIN_VALUE);
        SDL_SetJoystickVirtualAxis(joystick,SDL_GAMEPAD_AXIS_RIGHT_TRIGGER,Short.MIN_VALUE);
        System.out.println("FLOORCHECK virtual SDL type="+SDL_GetGamepadTypeForID(id));
    }
    void lock(boolean down) {
        if (!SDL_SetJoystickVirtualButton(joystick,SDL_GAMEPAD_BUTTON_RIGHT_STICK,down))
            throw new AssertionError("Cannot send virtual R3");
        SDL_UpdateGamepads();
        if (SDL_GetJoystickButton(joystick,SDL_GAMEPAD_BUTTON_RIGHT_STICK)!=down)
            throw new AssertionError("SDL did not deliver virtual R3="+down);
    }
    void circle(boolean down) {
        if (!SDL_SetJoystickVirtualButton(joystick,SDL_GAMEPAD_BUTTON_EAST,down))
            throw new AssertionError("Cannot send virtual Circle");
        SDL_UpdateGamepads();
        if (SDL_GetJoystickButton(joystick,SDL_GAMEPAD_BUTTON_EAST)!=down)
            throw new AssertionError("SDL did not deliver virtual Circle");
    }
    public void close() {
        SDL_CloseJoystick(joystick);
        SDL_DetachVirtualJoystick(id);
        SDL_QuitSubSystem(SDL_INIT_GAMEPAD);
        effect.free();
        light.free();
        vibration.free();
    }
}

#version 330 compatibility
uniform sampler2D colortex0;
in vec2 uv;
layout(location = 0) out vec4 color;
void main() {
    // A small white calibration patch in the personal pack's final pass.
    vec3 scene = texture(colortex0, uv).rgb;
    if (all(lessThan(abs(uv - vec2(0.94, 0.79)), vec2(0.012, 0.018)))) scene = vec3(1.0);
    color = vec4(scene, 1.0);
}

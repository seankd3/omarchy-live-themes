#version 300 es
// One step of the frost the glass reads (main.cpp, frost(); play/scene.js,
// frost()): `source` read into a target `resolution` pixels in size by one of
// three kernels. The frost is the world under a Gaussian as wide as
// Hyprland's blur of the film's `frost` (play/scene.js, frostWidth()): the
// world halved down to a level as coarse as that allows,
// a Gaussian there for the rest, and doubled back up. Each step spreads the
// light by a known amount and the amounts add (as variances), so the plan
// lands on the frost asked for; every kernel weighs its taps by where they
// fall, so a light moving across the world moves its glow with it, by any
// fraction of a pixel, without it stepping or pulsing.
precision highp float;
uniform sampler2D source;
uniform vec2 resolution;
uniform int kernel; // 0 halves, 1 is a Gaussian along `along`, 2 doubles
uniform vec2 along;
uniform float sigma; // the Gaussian's width, in source texels
layout(location = 0) out vec4 fragColor;

void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    if (kernel == 0) {
        // Halving: 13 taps over the 4x4 texels round each target pixel
        // (Jimenez 2014, Next Generation Post Processing in Call of Duty:
        // Advanced Warfare), which every source texel reaches by the same
        // total weight, so nothing it covers flickers as it moves.
        fragColor = texture(source, uv) * 0.125 +
            (textureOffset(source, uv, ivec2(-1, -1)) + textureOffset(source, uv, ivec2(1, -1)) +
             textureOffset(source, uv, ivec2(-1, 1)) + textureOffset(source, uv, ivec2(1, 1))) * 0.125 +
            (textureOffset(source, uv, ivec2(-2, 0)) + textureOffset(source, uv, ivec2(2, 0)) +
             textureOffset(source, uv, ivec2(0, -2)) + textureOffset(source, uv, ivec2(0, 2))) * 0.0625 +
            (textureOffset(source, uv, ivec2(-2, -2)) + textureOffset(source, uv, ivec2(2, -2)) +
             textureOffset(source, uv, ivec2(-2, 2)) + textureOffset(source, uv, ivec2(2, 2))) * 0.03125;
    } else if (kernel == 2) {
        // Doubling: the tent and bilinear filter give four weights per axis.
        // Each pair of adjacent weights is one bilinear read.
        vec2 size = vec2(textureSize(source, 0)), invSize = 1.0 / size;
        vec2 t = uv * size - 0.5, i = floor(t), f = t - i;
        vec2 a = 0.75 - 0.5 * f, b = 1.0 - a;
        vec2 p = (i + 0.5 - 0.25 * (1.0 - f) / a) * invSize;
        vec2 q = (i + 1.5 + 0.25 * f / b) * invSize;
        fragColor = a.y * (a.x * texture(source, p) + b.x * texture(source, vec2(q.x, p.y))) +
                    b.y * (a.x * texture(source, vec2(p.x, q.y)) + b.x * texture(source, q));
    } else {
        // A Gaussian along one axis within three widths. Each weight is
        // the last times a ratio that grows by q squared. Read adjacent
        // weights together with bilinear filtering.
        ivec2 size = textureSize(source, 0), c = ivec2(uv * vec2(size)), last = size - 1, step = ivec2(along);
        vec2 invSize = 1.0 / vec2(size), center = vec2(c) + 0.5;
        int   r = int(ceil(3.0 * sigma));
        float q = exp(-0.5 / (sigma * sigma)), q2 = q * q, w = 1.0, ratio = q;
        vec4  sum = texelFetch(source, c, 0);
        float total = 1.0;
        for (int k = 1; k < r; k += 2) {
            w *= ratio;
            ratio *= q2;
            float next = w * ratio;
            ratio *= q2;
            float weight = w + next;
            vec2 delta = along * (float(k) + next / weight);
            sum += weight * (texture(source, (center + delta) * invSize) + texture(source, (center - delta) * invSize));
            total += 2.0 * weight;
            w = next;
        }
        if ((r & 1) != 0) {
            w *= ratio;
            sum += w * (texelFetch(source, clamp(c + step * r, ivec2(0), last), 0) + texelFetch(source, clamp(c - step * r, ivec2(0), last), 0));
            total += 2.0 * w;
        }
        fragColor = sum / total;
    }
}

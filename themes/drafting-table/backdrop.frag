// omarchy-cinema contract 17
// Drafting Table: warm architectural vellum with a millimeter grid, compass
// construction arcs, and live CAD witness & dimension lines projecting between
// every open window. Dragging a window leaves a dashed projection ghost;
// snapping flashes vermilion registration ink marks; live agent output prints
// as monospace specification notes in the lower-right title block. Each
// window's frame adds precision L-shaped corner crop marks and callout ticks.

const vec3 VELLUM    = vec3(0.957, 0.945, 0.918);
const vec3 VELLUM_DK = vec3(0.915, 0.896, 0.858);
const vec3 INK       = vec3(0.11, 0.14, 0.19);
const vec3 COBALT    = vec3(0.12, 0.37, 0.66);
const vec3 VERMILION = vec3(0.76, 0.21, 0.16);
const vec3 GRAPHITE  = vec3(0.46, 0.49, 0.54);

// Crisp 1-pixel ink hairline attenuated cleanly on coarse frost passes.
float hairline(float d, float w) {
    float width = w + spread * 0.6;
    return (1.0 - smoothstep(0.0, width, abs(d))) / (1.0 + spread * 0.85);
}

// Dashed engineering construction line along coordinate `along`.
float dashed(float d, float along, float pitch, float duty) {
    return hairline(d, 0.9) * step(fract(along / pitch), duty);
}

// Architectural 45-degree tick mark at point `at`.
float archTick(vec2 px, vec2 at, float halfLen) {
    vec2 q = px - at;
    float diag = abs(q.x + q.y) * 0.7071;
    float span = abs(q.x - q.y) * 0.7071;
    return hairline(diag, 1.1) * (1.0 - smoothstep(halfLen - 0.5, halfLen + 0.5, span));
}

// Impulses stamp vermilion drafting ink (compass arcs, registration ticks).
void draftingAnswers(vec2 px, inout float cobaltInk, inout float vermInk) {
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.8) break;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 60.0) continue;
            float fade = swell(age, 0.08, 1.3);
            vermInk += hairline(front, 1.2) * 0.75 * fade;
            // Expanding compass crosshair at former center.
            vec2 q = px - e.xy;
            if (length(q) < 42.0) {
                vermInk += (hairline(q.x, 1.0) + hairline(q.y, 1.0)) * 0.45 * fade;
            }
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 4.0);
        if (kind == LAND) {
            float front = abs(d - age * 300.0);
            if (front > 50.0) continue;
            float fade = exp(-age * 2.2) * e.w;
            vermInk += hairline(front, 1.3) * 0.85 * fade;
            // Corner registration flashes.
            vec2 c = clamp(px, rect.xy, rect.xy + rect.zw);
            if (length(px - c) < 28.0 && d > 0.0) {
                vermInk += archTick(px, c, 9.0) * 0.9 * fade;
            }
        } else if (kind == OPEN) {
            if (age > 1.0) continue;
            float f = openingFront(d, min(age, 0.7));
            float fade = swell(age, 0.12, 0.95);
            cobaltInk += hairline(f, 1.2) * 0.75 * fade;
        } else if (kind == FOCUS) {
            float w = focusWarmth(max(d, 0.0), e);
            if (w <= 0.001) continue;
            cobaltInk += exp(-max(d, 0.0) / 22.0) * 0.35 * w;
        }
    }
}

vec4 backdrop(vec2 px) {
    // Warm architectural vellum paper with subtle radial desk lamp illumination.
    vec2 uv = px / max(resolution, vec2(1.0));
    float vignette = 1.0 - 0.045 * dot(uv - 0.5, uv - 0.5) * 4.0;
    float tooth = (spread == 0.0) ? (noise(px * 0.35) - 0.5) * 0.012 : 0.0;
    vec3 paper = mix(VELLUM_DK, VELLUM, clamp(vignette, 0.0, 1.0)) + tooth;

    float gridInk = 0.0;
    float cobaltInk = 0.0;
    float vermInk = 0.0;

    // Precision millimeter / 20px minor & 100px major drafting grid.
    vec2 gMinor = abs(fract(px / 20.0 + 0.5) - 0.5) * 20.0;
    vec2 gMajor = abs(fract(px / 100.0 + 0.5) - 0.5) * 100.0;
    if (spread == 0.0) {
        gridInk += max(hairline(gMinor.x, 0.75), hairline(gMinor.y, 0.75)) * 0.065;
    }
    gridInk += max(hairline(gMajor.x, 0.9), hairline(gMajor.y, 0.9)) * 0.14;

    // Outer technical drawing sheet border & margin ticks.
    float topY = reserved.x + 12.0;
    vec4 sheet = vec4(14.0, topY, resolution.x - 28.0, resolution.y - topY - 14.0);
    float dSheet = rectDistance(px, sheet, 0.0);
    gridInk += hairline(dSheet, 1.0) * 0.22;

    // Single window loop: shadows, live CAD witness lines, dimension ticks & motion ghosts.
    Seen seen = UNSEEN;
    float shadow = 0.0;
    float focusRounding = 4.0;

    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, vec2(0.45, 0.85), 10.0 + 14.0 * w.lift, 20.0 + 18.0 * w.lift));

        bool isFocus = (w.i == focusedIndex);
        float alpha = w.alpha;
        vec4 r = w.rect;

        // Horizontal & vertical CAD witness lines extending outward from window edges.
        if (w.d > 0.0 && w.d < 420.0) {
            float extFade = exp(-w.d / 240.0) * alpha;
            float nearYTop = hairline(px.y - r.y, 0.85);
            float nearYBot = hairline(px.y - (r.y + r.w), 0.85);
            float nearXLft = hairline(px.x - r.x, 0.85);
            float nearXRgt = hairline(px.x - (r.x + r.z), 0.85);
            float hExt = max(nearYTop, nearYBot) * step(0.0, max(r.x - px.x, px.x - (r.x + r.z)));
            float vExt = max(nearXLft, nearXRgt) * step(0.0, max(r.y - px.y, px.y - (r.y + r.w)));
            float extLine = max(hExt, vExt) * extFade;
            if (isFocus) cobaltInk += extLine * 0.42;
            else gridInk += extLine * 0.26;

            // Dimension rail 16px outside top and left edges with 45-deg architectural ticks!
            float topRailY = r.y - 16.0;
            if (px.x >= r.x - 8.0 && px.x <= r.x + r.z + 8.0 && abs(px.y - topRailY) < 12.0) {
                float rail = hairline(px.y - topRailY, 0.9) * step(r.x - 4.0, px.x) * step(px.x, r.x + r.z + 4.0);
                float ticks = archTick(px, vec2(r.x, topRailY), 6.0) + archTick(px, vec2(r.x + r.z, topRailY), 6.0);
                // Midpoint witness tick on the dimension bar.
                ticks += hairline(px.x - (r.x + r.z * 0.5), 0.9) * (1.0 - smoothstep(3.0, 4.0, abs(px.y - topRailY)));
                float dim = max(rail * 0.72, ticks * 0.88) * alpha;
                if (isFocus) cobaltInk += dim;
                else gridInk += dim * 0.75;
            }
            float lftRailX = r.x - 16.0;
            if (px.y >= r.y - 8.0 && px.y <= r.y + r.w + 8.0 && abs(px.x - lftRailX) < 12.0) {
                float rail = hairline(px.x - lftRailX, 0.9) * step(r.y - 4.0, px.y) * step(px.y, r.y + r.w + 4.0);
                float ticks = archTick(px, vec2(lftRailX, r.y), 6.0) + archTick(px, vec2(lftRailX, r.y + r.w), 6.0);
                float dim = max(rail * 0.72, ticks * 0.88) * alpha;
                if (isFocus) cobaltInk += dim;
                else gridInk += dim * 0.75;
            }
        }

        // Moving window leaves a dashed CAD projection ghost + vermilion leader vector!
        float spd = length(w.velocity);
        if (spd > 35.0 && w.d > 0.0 && w.d < 300.0) {
            float s = wakeStrength(w, 1200.0);
            vec4 prev = ago(w, 0.14);
            float dPrev = rectDistance(px, prev, w.rounding);
            if (abs(dPrev) < 3.0) {
                float perim = around(px, prev) * 2.0 * (prev.z + prev.w);
                cobaltInk += dashed(dPrev, perim, 14.0, 0.55) * 0.65 * s;
            }
            // Leader line connecting previous corner to current corner.
            float seg = segment(px, prev.xy, r.xy);
            vermInk += hairline(seg, 1.1) * 0.65 * s;
        }
    }

    // Subtle rotating drafting compass arc sweeping slowly around the focused pane.
    if (focusAlpha > 0.0 && spread == 0.0) {
        vec2 fMid = focused.xy + focused.zw * 0.5;
        float radius = length(focused.zw) * 0.52 + 18.0 + 4.0 * sin(cycle(20.0) * TAU);
        float dCirc = abs(length(px - fMid) - radius);
        if (dCirc < 4.0) {
            float ang = atan(px.y - fMid.y, px.x - fMid.x);
            float arcPhase = fract((ang / TAU) + cycle(60.0));
            float arcMask = step(0.05, arcPhase) * step(arcPhase, 0.22) + step(0.55, arcPhase) * step(arcPhase, 0.72);
            cobaltInk += dashed(dCirc, ang * radius, 16.0, 0.6) * arcMask * 0.28 * focusAlpha;
        }
    }

    // Bottom-right architectural title block with live agent spec text + voice vernier gauge!
    float tbW = 460.0, tbH = 44.0;
    vec4 tb = vec4(resolution.x - tbW - 22.0, resolution.y - tbH - 22.0, tbW, tbH);
    if (spread == 0.0 && px.x >= tb.x - 4.0 && px.x <= tb.x + tb.z + 4.0 && px.y >= tb.y - 4.0 && px.y <= tb.y + tb.w + 4.0) {
        float dTb = rectDistance(px, tb, 0.0);
        gridInk += hairline(dTb, 1.0) * 0.38;
        // Divider separating voice gauge (left 92px) from live spec text (right).
        float divX = tb.x + 92.0;
        if (px.y >= tb.y && px.y <= tb.y + tb.w) {
            gridInk += hairline(px.x - divX, 0.9) * 0.30;
        }
        // Live voice vernier bar inside left cell.
        if (px.x > tb.x + 10.0 && px.x < divX - 10.0 && px.y > tb.y + 16.0 && px.y < tb.y + 28.0) {
            float u = (px.x - (tb.x + 10.0)) / (divX - tb.x - 20.0);
            float tick = hairline(mod(px.x - tb.x, 8.0), 0.75) * 0.25;
            gridInk += tick;
            float vLevel = max(voice, 0.08 + 0.04 * sin(cycle(6.0) * TAU));
            if (u <= vLevel) vermInk += 0.55;
        }
        // Live agent feed characters printed cleanly as 2 rows of monospace spec notes!
        if (feedCount > 0 && px.x > divX + 8.0 && px.x < tb.x + tb.z - 8.0 && px.y > tb.y + 6.0 && px.y < tb.y + tb.w - 6.0) {
            vec2 local = px - vec2(divX + 8.0, tb.y + 7.0);
            vec2 cell = vec2(8.0, 15.0);
            ivec2 gIdx = ivec2(floor(local / cell));
            if (gIdx.y >= 0 && gIdx.y < 2 && gIdx.x >= 0 && gIdx.x < 43) {
                int idx = (1 - gIdx.y) * 43 + (42 - gIdx.x);
                int code = feedChar(idx);
                if (code > 32) {
                    float cov = glyph(code, fract(local / cell));
                    cobaltInk += cov * 0.82;
                }
            }
        }
    }

    if (impulseCount > 0) draftingAnswers(px, cobaltInk, vermInk);

    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    // Keep the sheet calm and bright behind frosted glass so muted dark ink keeps >4.5:1.
    float inkCalm = mix(1.0, 0.38, max(inside, spread > 0.0 ? 0.75 : 0.0));

    vec3 col = paper;
    col = mix(col, VELLUM_DK * 0.94, shadow * 0.35 * (1.0 - inside));
    col = mix(col, GRAPHITE, clamp(gridInk * inkCalm, 0.0, 0.55));
    col = mix(col, COBALT, clamp(cobaltInk * inkCalm, 0.0, 0.85));
    col = mix(col, VERMILION, clamp(vermInk * inkCalm, 0.0, 0.90));

    // Crisp cobalt rule under the top bar.
    float below;
    if (atBar(px, below)) {
        col = mix(col, COBALT, hairline(below, 1.0) * 0.45);
    }

    // Ensure frost floor stays bright on light mode.
    if (spread > 0.0) col = max(col, vec3(0.84, 0.82, 0.78));
    return vec4(col, 1.0);
}

// Technical L-shaped drafting corner crop marks & hairline ink border.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    vec4 r = w.rect;
    bool focus = w.i == focusedIndex;
    float rim = 1.0 - smoothstep(0.4, 1.5, abs(d - 0.5));

    // Corner crop marks 6px outside each of the 4 corners.
    vec2 rel = px - r.xy;
    vec2 distCorner = min(rel, r.zw - rel);
    float nearCornerX = 1.0 - smoothstep(14.0, 16.0, abs(distCorner.x));
    float nearCornerY = 1.0 - smoothstep(14.0, 16.0, abs(distCorner.y));
    float cropH = (1.0 - smoothstep(0.4, 1.3, abs(d - 6.0))) * nearCornerX * step(0.0, d);
    float cropV = (1.0 - smoothstep(0.4, 1.3, abs(d - 6.0))) * nearCornerY * step(0.0, d);
    float crop = max(cropH, cropV) * (focus ? 0.85 : 0.35);

    float flare = focus ? windowFlare(w.i, 0.8) : 0.0;
    vec3 ink = focus ? mix(COBALT, VERMILION, clamp(flare * 0.9, 0.0, 1.0)) : GRAPHITE * 0.85;
    float a = clamp(max(rim * (focus ? 0.9 : 0.45), crop), 0.0, 1.0);
    return vec4(ink * a, a);
}

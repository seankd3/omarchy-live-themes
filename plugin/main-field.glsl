// The physics field program's main: advances the persistent 1/4-res RGBA16F
// simulation state one fixed substep (dt) from the previous state (`field`).
void main() {
    fragColor = stepField(v_px);
}

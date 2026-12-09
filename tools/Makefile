# The hidden desktops' helpers (tools/hidden-desktop, tools/check-shader-reload):
# frameclock, a Wayland compositor with no screen, and frametrace, which reads
# the time the plugin draws with; and the probes that run the plugin's own
# code alone: glass-probe (tools/check-glass) and materials-probe
# (tools/check-materials).

BUILD := build
vpath %.xml /usr/share/wayland-protocols/stable/xdg-shell /usr/share/wayland-protocols/stable/linux-dmabuf
PROTOCOLS := xdg-shell linux-dmabuf-v1

all: $(BUILD)/frameclock $(BUILD)/frametrace.so $(BUILD)/glass-probe $(BUILD)/materials-probe

$(BUILD)/frameclock: frameclock.c $(PROTOCOLS:%=$(BUILD)/%-server-protocol.h) $(PROTOCOLS:%=$(BUILD)/%-protocol.c)
	gcc -O2 -I$(BUILD) -o $@ frameclock.c $(PROTOCOLS:%=$(BUILD)/%-protocol.c) $(shell pkg-config --cflags --libs wayland-server egl gbm glesv2)

$(BUILD)/%-server-protocol.h: %.xml
	@mkdir -p $(BUILD)
	wayland-scanner server-header $< $@

$(BUILD)/%-protocol.c: %.xml
	@mkdir -p $(BUILD)
	wayland-scanner private-code $< $@

$(BUILD)/frametrace.so: frametrace.c
	@mkdir -p $(BUILD)
	gcc -O2 -shared -fPIC -o $@ frametrace.c -ldl

$(BUILD)/glass-probe: glass-probe.cpp ../plugin/glass.hpp
	@mkdir -p $(BUILD)
	g++ -std=c++23 -O1 -Wall -Wextra -I$(shell pkg-config --variable=prefix hyprland)/include -o $@ glass-probe.cpp

$(BUILD)/materials-probe: materials-probe.cpp ../plugin/materials.hpp
	@mkdir -p $(BUILD)
	g++ -std=c++23 -O1 -Wall -Wextra -o $@ materials-probe.cpp

.PHONY: all

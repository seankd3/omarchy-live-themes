# Builds backdrop.so against the installed Hyprland, with the shader contract
# and the two mains a film's shader is linked with compiled in, and installs
# the engine in ENGINE: the plugin, film.lua, the lenses a theme names
# (plugin/theme.hpp, filmShaders()), and the materials a theme's settings
# rest on with their Lua resolver (plugin/materials.hpp, materials.lua).
# -Wno-psabi: GCC's note that an ABI changed in GCC 10.1 for a pair passed by
# value, which only matters across objects built by GCCs either side of it. The package installs it in
# /usr/lib/omarchy-cinema, ./install in ~/.local/lib/omarchy-cinema.

BUILD   ?= build
ENGINE  ?= $(HOME)/.local/lib/omarchy-cinema
DEPS    := hyprland hyprgraphics cairo libdrm libinput libudev pixman-1 wayland-server xkbcommon
CXXFLAGS = -std=c++23 -O2 -fPIC -Wno-psabi -fno-gnu-unique -I$(BUILD) $(shell pkg-config --cflags $(DEPS))
LDLIBS   = $(shell pkg-config --libs $(DEPS)) -lrt
VERSION := $(shell pkg-config --variable=prefix hyprland)/hyprland/src/version.h

$(BUILD)/backdrop.so: main.cpp $(wildcard *.hpp) $(BUILD)/contract.inc $(BUILD)/dither.inc $(BUILD)/main-backdrop.inc $(BUILD)/main-frame.inc $(BUILD)/main-field.inc $(BUILD)/glass.inc $(BUILD)/frost.inc $(BUILD)/small-world.inc $(BUILD)/hyprland
	$(CXX) $(CXXFLAGS) -shared -o $@ main.cpp $(LDLIBS)

# The plugin refuses to load into a Hyprland other than the one its headers
# describe, and a package's files keep their own dates, so this names the
# headers by their version file's content and changes only when it does.
$(BUILD)/hyprland: FORCE
	@mkdir -p $(BUILD)
	@sha256sum $(VERSION) | cmp -s - $@ || sha256sum $(VERSION) > $@

# The shader contract and the two mains a film's shader is linked with are
# compiled in, so a film and the uniforms the plugin sets always come from the
# same build; tools/preview.py reads the same files. The film itself is the
# applied theme's own backdrop.frag, read at every theme switch.
$(BUILD)/%.inc: %.glsl
	mkdir -p $(BUILD)
	{ printf 'R"__glsl__('; cat $<; printf ')__glsl__"'; } > $@

# A new file for the plugin, then renamed: Hyprland has the old one mapped.
install: $(BUILD)/backdrop.so
	install -d $(DESTDIR)$(ENGINE)
	install -m 755 $< $(DESTDIR)$(ENGINE)/backdrop.so.new
	mv $(DESTDIR)$(ENGINE)/backdrop.so.new $(DESTDIR)$(ENGINE)/backdrop.so
	install -m 644 ../film.lua $(DESTDIR)$(ENGINE)/film.lua
	install -d $(DESTDIR)$(ENGINE)/lenses
	rm -f $(DESTDIR)$(ENGINE)/lenses/*.frag
	install -m 644 ../lenses/*.frag $(DESTDIR)$(ENGINE)/lenses/
	install -m 644 ../materials.lua $(DESTDIR)$(ENGINE)/materials.lua
	install -d $(DESTDIR)$(ENGINE)/materials
	rm -f $(DESTDIR)$(ENGINE)/materials/*.toml
	install -m 644 ../materials/*.toml $(DESTDIR)$(ENGINE)/materials/

FORCE:
.PHONY: install FORCE

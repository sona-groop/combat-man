# SPDX-License-Identifier: AGPL-3.0-or-later
# Combat Man. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core, libsoup_3, glib-networking
, gsettings-desktop-schemas, python3, espeak-ng, procps, piper-tts }:

stdenv.mkDerivation {
  pname = "combat-man";
  version = "1.8.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core libsoup_3 glib-networking gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/combat-man
    mkdir -p $d/www $d/linux $out/bin
    cp www/boxing.js www/sounds.js www/draw.js www/lessons.js www/mma.js $d/www/
    cp -r www/sounds $d/www/
    cp linux/main.js linux/makesounds.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/combat-man <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/combat-man
    install -Dm644 data/org.sona.CombatMan.desktop $out/share/applications/org.sona.CombatMan.desktop
    install -Dm644 data/org.sona.CombatMan.svg $out/share/icons/hicolor/scalable/apps/org.sona.CombatMan.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]} --set-default BP_PIPER ${piper-tts}/bin/piper)
  '';
  meta = {
    description = "Combat Man: a boxing career with real-time fights by sound, a gym and AI announcers, for blind and sighted players";
    license = lib.licenses.agpl3Plus;
    mainProgram = "combat-man";
    platforms = lib.platforms.linux;
  };
}

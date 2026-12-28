# SPDX-License-Identifier: AGPL-3.0-or-later
# Sona Knockout. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core, libsoup_3, glib-networking
, gsettings-desktop-schemas, python3, espeak-ng, procps, piper-tts }:

stdenv.mkDerivation {
  pname = "sona-knockout";
  version = "1.3.2";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core libsoup_3 glib-networking gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/sona-knockout
    mkdir -p $d/www $d/linux $out/bin
    cp www/boxing.js www/sounds.js www/draw.js $d/www/
    cp -r www/sounds $d/www/
    cp linux/main.js linux/makesounds.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/sona-knockout <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/sona-knockout
    install -Dm644 data/org.sona.Knockout.desktop $out/share/applications/org.sona.Knockout.desktop
    install -Dm644 data/org.sona.Knockout.svg $out/share/icons/hicolor/scalable/apps/org.sona.Knockout.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]} --set-default BP_PIPER ${piper-tts}/bin/piper)
  '';
  meta = {
    description = "Sona Knockout: a boxing career with real-time fights by sound, a gym and AI announcers, for blind and sighted players";
    license = lib.licenses.agpl3Plus;
    mainProgram = "sona-knockout";
    platforms = lib.platforms.linux;
  };
}

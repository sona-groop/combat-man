#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Tests the Linux download in a private container (rootless Podman): unpack
# CombatMan-Linux.tar.gz as a normal user and start it. The starter installs
# what is missing with the system's package manager (sudo), adds the Piper engine,
# then the app runs its self-test on a hidden screen inside the container.
#   nix-shell -p podman --run 'bash tests/distro-test.sh debian:stable [voices-folder output-folder]'
set -euo pipefail
cd "$(dirname "$0")/.."
IMG=$1; VOICES=${2:-}; OUT=${3:-}
case $IMG in
  debian*|ubuntu*) PREP="export DEBIAN_FRONTEND=noninteractive; apt-get update -qq && apt-get install -y -qq sudo curl ca-certificates xvfb dbus procps >/dev/null" ;;
  fedora*) PREP="dnf install -y -q sudo curl xorg-x11-server-Xvfb dbus-daemon procps-ng findutils >/dev/null" ;;
  archlinux*) PREP="pacman -Syu --noconfirm --needed sudo curl xorg-server-xvfb dbus procps-ng >/dev/null" ;;
  *) echo "unknown image"; exit 1 ;;
esac
VOL=(); [ -n "$VOICES" ] && VOL=(-v "$VOICES:/voices:ro" -v "$OUT:/out")
LOG=$(mktemp); trap 'rm -f "$LOG"' EXIT
podman run --rm -v "$PWD/dist:/dist:ro" "${VOL[@]}" "docker.io/library/$IMG" bash -c "
set -e
$PREP
useradd -m t; echo 't ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/t
su - t -c '
  cd /tmp && tar xzf /dist/CombatMan-Linux.tar.gz
  Xvfb :5 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & sleep 2
  export DISPLAY=:5 NO_AT_BRIDGE=1 BP_SILENT=1 BP_SELFTEST=1 
  dbus-run-session -- ./CombatMan/combat-man 2>&1 | grep -E \"SELFTEST|Error|error:|Installing|Installed|Piper|missing\" | grep -v Gtk-WARNING
  echo \"menu entry: \$(ls ~/.local/share/applications)\"
  echo \"Piper: \$(~/.local/share/sona-knockout/piper/piper --help >/dev/null 2>&1 && echo runs || echo missing)\"
  if [ -d /voices ]; then
    rm -rf ~/.config/sona-knockout; mkdir -p ~/.local/share/sona-knockout/voices && cp /voices/*.onnx /voices/*.onnx.json ~/.local/share/sona-knockout/voices/
    BP_SILENT= BP_TEST_AUDIO=1 BP_SELFTEST_CALLS=6 BP_KEEP_WAV=/out dbus-run-session -- ~/.local/bin/combat-man 2>&1 | grep -E \"SELFTEST|fell back\"
    echo \"Recordings kept: \$(ls /out | wc -l)\"
  fi
'
" 2>&1 | tee "$LOG"
# The app must really have started and passed its own test.
grep -q "SELFTEST OK" "$LOG" || { echo "FAILED on $IMG: no SELFTEST OK"; exit 1; }

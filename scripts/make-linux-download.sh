#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/CombatMan-Linux.tar.gz
# and dist/CombatMan-Linux-Installer.sh.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "combat-man" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=CombatMan/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/CombatMan" -type f -exec chmod a-x {} +
chmod +x "$W/CombatMan/combat-man" "$W/CombatMan"/scripts/*.sh
tar czf "$OUT/CombatMan-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" CombatMan
cp scripts/linux-installer.sh "$OUT/CombatMan-Linux-Installer.sh"
echo "Made $OUT/CombatMan-Linux.tar.gz and $OUT/CombatMan-Linux-Installer.sh from $TAG."

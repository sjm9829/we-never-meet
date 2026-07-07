#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SYSTEMD_HOME="$(systemctl --user show-environment | sed -n 's/^HOME=//p' | head -n 1)"
UNIT_DIR="${SYSTEMD_HOME:-${HOME}}/.config/systemd/user"

mkdir -p "$UNIT_DIR"
cp "$ROOT/ops/we-never-meet-backup.service" "$UNIT_DIR/we-never-meet-backup.service"
cp "$ROOT/ops/we-never-meet-backup.timer" "$UNIT_DIR/we-never-meet-backup.timer"

systemctl --user daemon-reload
systemctl --user enable we-never-meet-backup.timer
systemctl --user start we-never-meet-backup.timer

systemctl --user --no-pager --full status we-never-meet-backup.timer

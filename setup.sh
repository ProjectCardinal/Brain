#!/usr/bin/env bash
set -euo pipefail

echo "=========================================="
echo "  ProjectSAO Self-Host Setup Script"
echo "=========================================="

command -v node >/dev/null 2>&1 || { echo "Error: Node.js 22.5+ required (for built-in node:sqlite)."; exit 1; }
command -v java >/dev/null 2>&1 || { echo "Error: Java 25 required for PaperMC/Velocity."; exit 1; }

mkdir -p SAOMainServer/plugins SAODungeonServer/plugins VelocityProxy/plugins data

node scripts/init-config.js

echo ""
echo "Official Plugin Checklist (download manually from legitimate sources):"
echo "  - ModelEngine     (MythicCraft)"
echo "  - MythicMobs      (MythicCraft)"
echo "  - MythicDungeons  (MythicCraft)"
echo "  - MythicCrucible  (MythicCraft)"
echo "  - Citizens        (ci.citizensnpcs.co)"
echo "  - Quests          (SpigotMC / Modrinth)"
echo "  - Skript          (github.com/SkriptLang/Skript)"
echo ""
read -r -p "Do you accept the Minecraft EULA (https://aka.ms/MinecraftEULA)? [y/N] " eula_ok
if [[ "${eula_ok}" =~ ^[Yy]$ ]]; then
  echo "eula=true" > SAOMainServer/eula.txt
  echo "eula=true" > SAODungeonServer/eula.txt
  echo "EULA accepted for SAOMainServer and SAODungeonServer."
else
  echo "EULA not accepted yet. Edit eula.txt before starting PaperMC."
fi

echo ""
echo "Next steps:"
echo "  1. Run 'npm ci' to install Express.js."
echo "  2. Run 'npm test' to verify Cardinal core tests."
echo "  3. Start Cardinal (internal only, port 4928): npm start"
echo "  4. Start Velocity (25565), SAOMainServer (9G), and SAODungeonServer (4G)."

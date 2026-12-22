#!/usr/bin/env bash
set -euo pipefail

echo "=========================================="
echo "  ProjectSAO Self-Host Setup Script"
echo "=========================================="

command -v node >/dev/null 2>&1 || { echo "Error: Node.js 22.5+ required (for built-in node:sqlite)."; exit 1; }
command -v java >/dev/null 2>&1 || { echo "Error: Java 21+ required for PaperMC/Velocity."; exit 1; }

mkdir -p SAOMainServer/plugins SAODungeonServer/plugins VelocityProxy/plugins data

if [ ! -f .env ]; then
  SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  cat > .env <<EOF
CARDINAL_HOST=127.0.0.1
CARDINAL_PORT=4928
CARDINAL_DB_PATH=./data/cardinal.sqlite
CARDINAL_MAX_INVENTORY_SLOTS=54
DUAL_BLADES_MIN_SAMPLES=5
CARDINAL_BACKUP_KEEP=14
CARDINAL_SHARED_SECRET=${SECRET}
CARDINAL_MAX_PLAYERS=100
VELOCITY_PORT=25565
MAIN_SERVER_PORT=25566
DUNGEON_SERVER_PORT=25567
MAIN_SERVER_RAM=9G
DUNGEON_SERVER_RAM=4G
VELOCITY_RAM=1G
EOF
  echo "Generated .env with fresh HMAC shared secret."
fi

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
echo "  1. Run 'npm install' to install Express.js."
echo "  2. Run 'npm test' to verify Cardinal core tests."
echo "  3. Start Cardinal (internal only, port 4928): npm start"
echo "  4. Start Velocity (25565), SAOMainServer (9G), and SAODungeonServer (4G)."

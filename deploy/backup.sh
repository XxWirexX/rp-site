#!/bin/sh
# Sauvegarde automatique de la base Kataru (service "backup" de docker-compose.yml).
#
# Toutes les BACKUP_INTERVAL secondes (défaut : 24 h), un pg_dump au format
# "custom" (compressé, restaurable avec pg_restore) est écrit dans /backups,
# monté depuis ./backups à côté du docker-compose.yml sur le serveur.
# Les sauvegardes de plus de BACKUP_KEEP_DAYS jours (défaut : 14) sont effacées.
#
# Restauration : voir docs/BACKUPS.md.
set -eu

DIR=${BACKUP_DIR:-/backups}
INTERVAL=${BACKUP_INTERVAL:-86400}
KEEP_DAYS=${BACKUP_KEEP_DAYS:-14}
mkdir -p "$DIR"

backup() {
  name="kataru-$(date -u +%Y%m%d-%H%M%S).dump"
  # Écrit d'abord dans un fichier temporaire : une sauvegarde à moitié écrite
  # ne doit jamais avoir l'air complète.
  if pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$DIR/.$name.part"; then
    mv "$DIR/.$name.part" "$DIR/$name"
    echo "$(date -u +%FT%TZ) sauvegarde OK : $name ($(du -h "$DIR/$name" | cut -f1))"
  else
    rm -f "$DIR/.$name.part"
    echo "$(date -u +%FT%TZ) ÉCHEC de la sauvegarde" >&2
  fi
  find "$DIR" -name 'kataru-*.dump' -type f -mtime "+$KEEP_DAYS" -print -delete | sed 's/^/supprimée (trop ancienne) : /'
}

# Une sauvegarde au démarrage (donc à chaque déploiement), puis à intervalle fixe.
while true; do
  backup
  sleep "$INTERVAL"
done

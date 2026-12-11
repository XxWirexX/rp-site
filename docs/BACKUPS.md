# Sauvegardes de la base

Le service `backup` de `docker-compose.yml` sauvegarde la base Postgres :

- une sauvegarde au démarrage du service (donc à chaque déploiement), puis toutes les 24 h ;
- dans `~/projects/kataru/backups/` sur le serveur (dossier `backups/` à côté du `docker-compose.yml`) ;
- au format `pg_dump --format=custom` (compressé), fichiers `kataru-AAAAMMJJ-HHMMSS.dump` (heure UTC) ;
- les fichiers de plus de 14 jours sont effacés.

Réglages possibles dans le `.env` du serveur : `BACKUP_INTERVAL` (secondes, défaut `86400`) et `BACKUP_KEEP_DAYS` (défaut `14`).

## Vérifier

```sh
cd ~/projects/kataru
docker compose logs backup --tail 20   # « sauvegarde OK : kataru-… (taille) »
ls -lh backups/
```

## Restaurer

⚠️ Restaurer remplace le contenu actuel de la base. Couper l'API pendant l'opération.

```sh
cd ~/projects/kataru
docker compose stop api web
# Choisir la sauvegarde
F=backups/kataru-20261211-030000.dump
# Vider puis recharger la base
docker compose exec -T db psql -U kataru -d postgres -c "DROP DATABASE kataru WITH (FORCE);" -c "CREATE DATABASE kataru OWNER kataru;"
docker compose exec -T db pg_restore -U kataru -d kataru --no-owner < "$F"
docker compose up -d
```

Les migrations déjà appliquées font partie de la sauvegarde : au prochain déploiement, `migrate` n'applique que les plus récentes.

## Hors du serveur

Ces sauvegardes sont sur le même disque que la base : elles protègent contre une erreur (suppression, mauvaise migration), pas contre la perte du VPS. Pour ça, copier régulièrement le dossier ailleurs, par exemple depuis ton PC :

```sh
rsync -av vps:~/projects/kataru/backups/ ./kataru-backups/
```

Une copie automatique vers un stockage externe (S3, Backblaze…) pourra venir plus tard.

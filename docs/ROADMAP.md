# Kataru : priorisation MVP, V2, plus tard

> Basée sur les décisions du 9 décembre 2026 ([IDEAS.md §35](IDEAS.md#35-décisions-prises-9-décembre-2026)) :
> un seul univers, pas d'IA, une app qui remplace Discord, gratuite.
>
> Les numéros entre parenthèses renvoient aux sections de [IDEAS.md](IDEAS.md).
> C'est une proposition : tout se discute, on déplace les lignes librement.

## Principe directeur

Le MVP doit permettre de **faire tourner le RP d'origine sans Discord** : s'inscrire, créer ses persos, se faire valider, aller dans un lieu, écrire en tant que son perso, être notifié quand on vous répond. Tout le reste (économie, combat, IA…) vient ensuite, **un module à la fois**, chacun activable ou non par l'univers.

Règle de conception dès le MVP : même avec un seul univers, chaque donnée appartient à un `univers`. Le jour où on ouvre le multi-univers, on n'a rien à réécrire.

**Asynchrone et live, les deux** (comme sur Discord) : on bâtit **un seul modèle de scène**, un fil de posts persistant qui fonctionne très bien en asynchrone (on répond quand on peut, on est notifié). Par-dessus, une couche temps réel : les posts arrivent en direct, on voit qui est dans la scène et qui est en train d'écrire. Le même outil sert donc le RP par longs posts espacés et le RP rapide en direct, sans mode à choisir.

---

## MVP : « le RP d'origine tourne sans Discord »

### Comptes et persos
- Inscription / connexion (email + Discord OAuth pour faciliter la migration) (3.1)
- Profil joueur minimal (pseudo, avatar, fuseau horaire) (3.1)
- **Multi-persos natif** avec quota fixé par le staff (3.2)
- **Sélecteur de perso** au moment d'écrire (3.2)
- Statut du perso : actif, en pause, mort, archivé (3.2)

### Configuration de l'univers (version légère)
- Champs de fiche définis par le staff : texte, nombre, liste à choix, image, référence (2.2)
- Types d'entités simples : clans, villages, rangs… avec leurs champs (2.3)
- Vocabulaire personnalisable (« Ryō », « Village »…) (2.2)
- Règlement de l'univers à accepter (2.1)

### Fiches et recrutement
- Fiche générée depuis les champs, partie publique et partie secrète (4)
- Formulaire de candidature avec brouillon automatique (5)
- File de validation staff : soumise, modifs demandées, validée, refusée (5)
- Commentaires du staff sur la fiche (5)
- Validation des modifications de fiche après acceptation (5)

### Lieux et scènes
- Lieux hiérarchiques (pays > village > lieu) avec description et image (7.1)
- **Les scènes vivent dans les lieux** (remplace les salons) (6.2)
- Scène ouverte / privée, participants, statut en cours / terminée (6.2)
- Qui est présent dans un lieu (7.1)
- **Temps réel** dans les scènes : nouveaux posts en direct, présence (qui regarde la scène), indicateur « X est en train d'écrire » (6.2, 24)

### Écriture
- Poster **en tant que** perso (nom, avatar, couleur) ou en HRP (6.1)
- Éditeur avec mise en forme de base, dialogue / pensée / action distingués (6.1)
- Mentions de persos qui notifient (6.1)
- Édition avec historique, brouillons (6.1)
- Coulisses HRP attachées à chaque scène (23)
- Lanceur de dés simple et infalsifiable (`/roll 1d100`) (9)

### Notifications
- In-app + email : mention, réponse dans ma scène, fiche validée (24)
- File « à répondre » : les scènes où c'est à moi d'écrire (24)

### Staff
- Rôles : admin, MJ, modérateur, valideur (21)
- Poster en tant que narrateur / PNJ (21)
- Signalement d'un post, sanctions de base (avertissement, suspension) (22)
- Journal des actions staff (21)

### Communauté HRP
- Espace HRP : annonces, discussion générale (23)
- Messages privés entre joueurs (23)

### Lore
- Wiki simple : pages éditables par le staff, liées aux lieux, clans, persos (18)

### Socle technique
- Interface responsive (le RP se fait beaucoup sur téléphone) (29)
- Recherche basique (persos, lieux, wiki) (18)
- Sauvegardes automatiques (27)

---

## Avancement (11 décembre 2026)

Fait et déployé : comptes (email + Discord), univers et fiches configurables, persos et recrutement, lieux et scènes, posts et dés, temps réel.
Aussi fait : notifications in-app, mentions `@Perso`, file « à toi de répondre », accueil « Premiers pas » (PR 9), plusieurs univers (PR 11).
Aussi fait : onglet Staff (rôles, journal du staff), narrateur et PNJ (PR 12).
Aussi fait : signalements et sanctions (PR 13), une URL par page avec bouton retour du navigateur (PR 14).
Aussi fait : espace HRP, salons d'annonces et de discussion en direct (PR 15).
Aussi fait : messages privés entre joueurs, à deux ou en groupe (PR 16). Le signalement d'un message privé reste à faire.
Aussi fait : wiki de l'univers, pages du staff avec liens [[Page]], historique et recherche (PR 17).
Aussi fait : recherche globale (persos, scènes, posts, wiki) (PR 18).
Aussi fait : sauvegarde automatique quotidienne de la base sur le VPS, gardée 14 jours (PR 19, docs/BACKUPS.md). Copie hors du serveur à prévoir.
Chantier UX/UI commencé (PR 20) : nouvelle navigation, barre du haut compacte, menu latéral rangé en Jouer / Communauté / Staff, barre de raccourcis en bas sur téléphone.
PR 21 : guide du joueur (page « Comment on joue », exemples de mise en forme rendus), accueil de l'univers avec sa présentation, aides en situation (rejoindre une scène ouverte, pas encore de perso validé).
PR 22 : écran de scène, barre de mise en forme (action, dialogue, pensée, gras, mention, dés), aperçu avant envoi, avatar du perso choisi, zone qui grandit avec le texte, largeur de lecture limitée.

Reste pour le MVP, dans l'ordre prévu :
1. Notifications par email (BullMQ + SMTP), réglables par joueur

## Chantier UX/UI (une fois la base fonctionnelle solide)

Retour de Wire (11 décembre) : aujourd'hui on ne comprend pas intuitivement comment faire du RP. Jusqu'ici on a construit le fonctionnel ; un accueil « Premiers pas » minimal existe depuis la PR 9. Le vrai chantier, à mener après le MVP fonctionnel :
- **Parcours du nouveau joueur** de bout en bout : inscription → règlement → création de perso guidée → validation → première scène, avec des écrans vides qui expliquent quoi faire
- **Navigation** repensée : menus, URLs partageables, retour arrière du navigateur, accès rapide à « mes scènes »
- **Écran de scène** : lecture confortable des longs posts, éditeur plus riche (aperçu, barre de mise en forme), sélecteur de perso plus visible
- **Mobile d'abord** : le RP se fait beaucoup sur téléphone (29)
- **Identité visuelle** : thème, typographie, thèmes par univers
- Tests avec 2-3 joueurs du RP d'origine pour repérer ce qui bloque

---

## V2 : les modules de jeu (un par un, dans cet ordre suggéré)

1. **Inventaire, monnaie et boutiques** : le gros manque côté Discord (12.1 à 12.3)
2. **Progression** : XP, rangs, techniques apprises depuis la fiche, validation de nouvelles techniques (11)
3. **Factions** : rangs internes, QG, trésorerie, annonces de faction (13.1)
4. **Missions** : tableau de missions, récompenses, rapports (16.1)
5. **Combat semi-automatique** : jauges, coût des techniques, statuts, récap (10)
6. **Temps in-game** : date, calendrier, scènes datées, flashbacks (8)
7. **Relations entre persos** et arbre généalogique (14)
8. **Événements** : calendrier, inscriptions, tournois (16.2)
9. **Carte interactive** à partir d'une image + zones cliquables (7.2)
10. **PWA** : app installable et notifications push (24, 29)
11. **Import depuis Discord / Tupperbox** pour faciliter la migration (28)
12. Consentement : lignes et voiles, avertissements de contenu (22)
13. Statistiques staff et gestion de l'inactivité (21)

---

## Plus tard (V3 et au-delà)

- **IA en couches** : aide à l'écriture, PNJ IA, narrateur, relances, modération, assistant lore (20)
- **Multi-univers** : création d'univers par n'importe qui, templates, annuaire public (2.1, 30)
- Politique avancée : élections, lois, guerres de territoire (13.2)
- Enquête : indices, carnet, connaissances par perso (15)
- Monde vivant : actions de fond, simulation, gazette automatique (17)
- Artisanat et ressources (12.4)
- Combat tactique sur grille, batailles de masse (10)
- Exports (livre du perso, EPUB / PDF), rétrospective annuelle (27)
- Gamification : badges, saisons, classements (26)
- Ambiance : musique par lieu, thèmes visuels par lieu (25)
- Monétisation (31)
- Idées folles (34)

## Hors scope pour l'instant

- Bot Discord compagnon (on remplace Discord, on ne s'y branche pas)
- Application mobile native (la PWA suffit en attendant)
- Marketplace de templates

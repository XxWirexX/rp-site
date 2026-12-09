# Kataru : boîte à idées

*Plateforme de RP textuel multi-univers.*

> Phase 1 : on liste **tout** ce qui est faisable, sans juger ni prioriser.
> Phase 2 : priorisation (MVP / V2 / plus tard / jamais).
> Phase 3 : on attaque le code.
>
> **Phase 2 en cours** : les décisions prises sont en bas (§35), la priorisation est dans [ROADMAP.md](ROADMAP.md) et la stack dans [STACK.md](STACK.md).
>
> Chaque idée est volontairement courte. Les idées entre crochets [Discord] rappellent la douleur d'origine qu'elles résolvent.
> Pour prioriser plus tard, on pourra annoter chaque ligne avec : `MVP`, `V2`, `V3`, `?`, `non`.

---

## Sommaire

1. [Le constat de départ (ce qui fait mal sur Discord)](#1-le-constat-de-départ)
2. [Univers et configuration par le MJ](#2-univers-et-configuration-par-le-mj)
3. [Comptes, joueurs et personnages](#3-comptes-joueurs-et-personnages)
4. [Fiches de personnage et attributs](#4-fiches-de-personnage-et-attributs)
5. [Recrutement et validation](#5-recrutement-et-validation)
6. [Écriture, messages et scènes](#6-écriture-messages-et-scènes)
7. [Lieux, carte et déplacements](#7-lieux-carte-et-déplacements)
8. [Temps et temporalité](#8-temps-et-temporalité)
9. [Dés, hasard et résolution d'actions](#9-dés-hasard-et-résolution-dactions)
10. [Combat](#10-combat)
11. [Progression, compétences et pouvoirs](#11-progression-compétences-et-pouvoirs)
12. [Économie, objets, boutiques et artisanat](#12-économie-objets-boutiques-et-artisanat)
13. [Factions, organisations et politique](#13-factions-organisations-et-politique)
14. [Relations sociales, réputation et romance](#14-relations-sociales-réputation-et-romance)
15. [Enquête, mystère et information](#15-enquête-mystère-et-information)
16. [Quêtes, missions et événements](#16-quêtes-missions-et-événements)
17. [Monde vivant et sandbox](#17-monde-vivant-et-sandbox)
18. [Lore, wiki et mémoire de l'univers](#18-lore-wiki-et-mémoire-de-lunivers)
19. [PNJ](#19-pnj)
20. [Intelligence artificielle](#20-intelligence-artificielle)
21. [Outils MJ et staff](#21-outils-mj-et-staff)
22. [Modération, sécurité et consentement](#22-modération-sécurité-et-consentement)
23. [Communauté et hors-RP (HRP)](#23-communauté-et-hors-rp-hrp)
24. [Notifications, rythme et rétention](#24-notifications-rythme-et-rétention)
25. [Médias, ambiance et immersion](#25-médias-ambiance-et-immersion)
26. [Gamification et méta-jeu](#26-gamification-et-méta-jeu)
27. [Archives, export et mémoire des joueurs](#27-archives-export-et-mémoire-des-joueurs)
28. [Intégrations externes](#28-intégrations-externes)
29. [Accessibilité, langues et confort](#29-accessibilité-langues-et-confort)
30. [Plateforme multi-serveurs et découverte](#30-plateforme-multi-serveurs-et-découverte)
31. [Monétisation éventuelle](#31-monétisation-éventuelle)
32. [Technique et architecture (pistes, pas des choix)](#32-technique-et-architecture)
33. [Légal et données](#33-légal-et-données)
34. [Idées folles / à creuser](#34-idées-folles--à-creuser)
35. [Décisions prises](#35-décisions-prises-9-décembre-2026)

---

## 1. Le constat de départ

Ce que la plateforme doit rendre natif, au lieu de le bricoler :

| Bricolage Discord | Équivalent natif visé |
|---|---|
| Tupperbox / webhooks pour parler en tant que perso | Chaque message est posté « en tant que » un personnage, avatar et nom inclus |
| Un salon = un lieu | Une carte de lieux, les scènes vivent dans les lieux |
| Les rôles Discord comme fiche (clan, rang, élément…) | Attributs typés sur la fiche, lisibles par le système |
| Fiche postée dans un salon, validée à la main | Formulaire de recrutement + workflow de validation |
| Doubles comptes pour plusieurs persos | Multi-persos natif sur un seul compte |
| Bots de shop pénibles à configurer | Économie, inventaire et boutiques intégrés |
| Lore éparpillé dans des messages épinglés / Google Docs | Wiki intégré, lié aux persos, lieux et factions |
| Aucune aide à l'écriture | Couches d'IA optionnelles |

---

## 2. Univers et configuration par le MJ

### 2.1 Création d'univers
- Créer un univers (serveur de RP) avec nom, description, bannière, logo, thème visuel.
- Choisir un **genre** de départ (fantasy, ninja/shonen, SF, cyberpunk, post-apo, contemporain, historique, horreur, super-héros, western, pirates, école/académie, mafia, vampire/urbain, spatial, mecha, slice of life…) qui pré-remplit des templates.
- **Templates d'univers** prêts à l'emploi (ex. « Monde ninja » avec villages, clans, rangs, éléments) que le MJ modifie.
- Import / export d'une configuration d'univers (JSON) pour la partager ou la dupliquer.
- Marketplace / bibliothèque communautaire de templates d'univers.
- Cloner un univers existant (pour une saison 2, un AU, un test).
- Univers public, privé, sur invitation, ou caché.
- Charte / règlement de l'univers, à accepter à l'inscription.
- Plusieurs « tons » configurables : dark, léger, mature (18+), tout public.

### 2.2 Système de règles configurable
- Le MJ définit ses **types d'attributs** : nombre, jauge (PV/chakra/mana), texte, liste à choix, multi-choix, booléen, date, image, référence vers un autre élément (clan, faction, lieu).
- Attributs calculés (formules : `PV max = 50 + Endurance × 10`).
- Règles d'affichage : public, privé (joueur + staff), secret (staff seulement).
- Choix du **moteur de résolution** : aucun (RP libre / narratif), dés, cartes, comparaison de stats, système maison.
- Presets de systèmes connus génériques (d100, d20 + modificateur, pool de d6, 2d6 PbtA-like, Fate-like, sans dés) sans reprendre de marque déposée.
- Activer / désactiver chaque module : économie, combat, carte, temps, factions, IA, etc. Un univers « RP pur » doit rester simple.
- Vocabulaire personnalisable : renommer « PV » en « Chakra », « Or » en « Ryō », « Faction » en « Village », « Niveau » en « Rang ».
- Règles maison en texte libre consultables par les joueurs.
- Versionning des règles (historique des changements, annonce aux joueurs).

### 2.3 Entités configurables (le cœur générique)
- Types d'entités définis par le MJ : Clans, Races, Classes, Écoles, Villages, Guildes, Métiers, Religions, Éléments, Pouvoirs, Objets…
- Chaque type a ses propres champs.
- Relations entre entités (un clan appartient à un village, un pouvoir requiert un élément).
- Limites et quotas (max 3 Uchiha-like dans le clan X, slots de pouvoir rares limités).
- Entités verrouillées (accessibles seulement après validation / achat / événement).

---

## 3. Comptes, joueurs et personnages

### 3.1 Compte joueur
- Un compte unique, plusieurs univers, plusieurs persos par univers.
- Connexion email, Discord OAuth, Google, passkey.
- Profil joueur HRP (pseudo, avatar, bio, disponibilités, fuseau horaire, préférences de RP).
- Préférences : longueur de réponse habituelle, rythme, thèmes acceptés / refusés (voir consentement).
- Badges et historique (univers joués, ancienneté).
- Profil joueur public ou masqué par univers (anonymat possible entre joueurs).

### 3.2 Multi-personnages
- Plusieurs persos par compte, quota défini par le MJ (ex. 2 persos, +1 par palier d'activité).
- **Sélecteur de perso** rapide au moment d'écrire (comme Tupperbox, mais natif).
- Raccourci de proxy à la Tupperbox (`k: texte` pour parler en tant que Kaito) pour les habitués.
- Persos liés au même joueur invisibles comme tels aux autres (anti-métagaming), visibles par le staff.
- Règles anti-abus : interdire à deux persos du même joueur d'interagir, ou de s'échanger de l'argent.
- Persos secondaires « légers » (familier, invocation, sbire) rattachés à un perso principal.
- Persos partagés (un PNJ co-joué par plusieurs joueurs, un groupe).
- Alias / identités secrètes / déguisements (le perso parle sous un faux nom, le système garde la vraie identité).
- Transformations / formes (forme normale, forme éveillée) avec avatar et stats alternatifs.
- Statut du perso : actif, en pause, absent, mort, disparu, retraité, archivé.
- Mort et succession : héritier, réincarnation, transfert partiel d'XP vers un nouveau perso.
- Adoption de persos abandonnés (un joueur reprend un perso avec accord du staff).

---

## 4. Fiches de personnage et attributs

- Fiche générée à partir des champs définis par le MJ.
- Sections : identité, physique, caractère, histoire, capacités, inventaire, relations, chronologie.
- Avatar, galerie d'images, faceclaim (avec crédit de l'artiste), couleur de message.
- Champs à longueur minimale (histoire ≥ 300 mots) et validation de format.
- **Fiche vivante** : les stats évoluent automatiquement (combat, achats, XP).
- Historique des modifications de fiche (qui a changé quoi, quand).
- Parties secrètes de la fiche (secret du perso, connu du staff seulement, révélable plus tard).
- Fiche courte (carte d'identité en survol) et fiche complète.
- Comparaison de deux fiches (utile au staff et pour le combat).
- Export de fiche en image / PDF.
- Fiche « connue par les autres » vs fiche réelle (ce que les autres persos savent de lui).
- Journal intime du perso (privé, ou partageable).
- Chronologie personnelle : événements marquants auto-ajoutés (première mission, blessure grave, promotion).
- Tags d'apparence / traits pour la recherche (« cheveux blancs », « borgne »).
- État courant : blessures, fatigue, humeur, statuts (empoisonné, aveugle, sous genjutsu), équipement porté.
- Thème musical du perso.

---

## 5. Recrutement et validation

- Formulaire de candidature généré à partir de la fiche.
- Brouillon sauvegardé automatiquement.
- File d'attente de validation pour le staff, avec statut : brouillon, soumise, en relecture, modifs demandées, validée, refusée.
- **Commentaires ligne par ligne** sur la fiche (comme une review de code).
- Plusieurs valideurs requis (ex. 2 validations staff).
- Grille de validation configurable (checklist : orthographe, cohérence lore, puissance raisonnable).
- Templates de réponses (« Ton histoire est trop courte »…).
- Test de RP à l'entrée (écrire un court post sur une situation donnée).
- QCM sur le règlement / le lore avant de pouvoir candidater.
- Places limitées / liste d'attente pour certains clans ou rôles.
- Recrutement fermé / ouvert par période.
- Pré-réservation d'un faceclaim ou d'un nom.
- Notifications au joueur à chaque étape.
- Statistiques de recrutement (délai moyen de validation, taux de refus).
- Validation de **modifications** de fiche après acceptation (nouveau pouvoir, changement d'histoire).
- Parrainage : un joueur ancien parraine et guide un nouveau.
- Pré-vérification IA (cohérence avec le lore, longueur, puissance) avant passage au staff.

---

## 6. Écriture, messages et scènes

### 6.1 Messages
- Poster **en tant que** perso (avatar, nom, couleur) ou en HRP.
- Éditeur riche : gras, italique, couleurs de dialogue, citations, spoilers, séparateurs.
- Distinction visuelle automatique : dialogue, pensée, action, narration (ex. `« »` = parole, `*…*` = pensée).
- Couleur de dialogue par perso.
- Mentions de persos (`@Kaito`) qui notifient le joueur.
- Mentions d'objets, lieux, techniques avec carte de survol.
- Édition et historique des modifications, suppression avec trace pour le staff.
- Brouillons multiples sauvegardés.
- Compteur de mots / caractères et minimum configurable par scène.
- Prévisualisation avant envoi.
- Messages programmés (publier à telle heure).
- Réactions HRP sur les posts (sans polluer le RP).
- Notes de bas de post HRP (« dispo ce soir », « j'attends Kaito »).
- Messages chuchotés : visibles seulement par certains persos présents.
- Messages visibles selon une condition (seuls les persos avec Perception ≥ 5 voient ce détail).
- Messages en langue fictive (traduits seulement pour les persos qui la parlent).
- Liens vers un post précis (permaliens).
- Correcteur orthographique / grammatical.

### 6.2 Scènes / sujets
- Une **scène** = un fil de RP dans un lieu, à un moment, avec des participants.
- Types : libre, privée (sur invitation), ouverte, mission, combat, événement, flashback, rêve, HRP.
- Liste des participants et prochain à écrire.
- **Ordre de passage** : libre, tour par tour fixe, initiative, au premier qui répond.
- Délai de réponse par tour (avec relance et possibilité de « passer »).
- Statut de scène : en cours, en pause, terminée, abandonnée, archivée.
- Résumé de scène (écrit par les joueurs ou généré par IA).
- Scènes parallèles / branches (« pendant ce temps… »).
- Scène liée à une autre (suite, prequel).
- Scènes en différé (RP par posts longs, asynchrone) et scènes en direct (chat rapide, synchrone).
- Mode « RP rapide » avec messages courts type chat, et mode « RP littéraire » avec posts longs.
- Fusion / scission de scènes.
- Rejoindre une scène en cours (avec accord des participants).
- Quitter une scène proprement (post de sortie).
- Marquer une scène comme canon ou non-canon.
- Contenu sensible signalé en tête de scène.

### 6.3 Formats spéciaux
- Lettres / courriers entre persos (avec délai d'acheminement selon la distance).
- Journal, gazette, affiches, avis de recherche.
- Rapports de mission.
- Messagerie in-universe (téléphone, holo, corbeau, chakra télépathique) selon l'univers.
- Réseau social fictif in-universe (fil d'actu à la Twitter/Instagram dans un RP contemporain/cyberpunk).
- Forum in-universe (tableau d'affichage de la taverne).
- Livres et documents lisibles trouvés en jeu.

---

## 7. Lieux, carte et déplacements

### 7.1 Lieux
- Lieux hiérarchiques : monde > pays > ville > quartier > bâtiment > pièce.
- Chaque lieu : description, image, ambiance sonore, règles spéciales, propriétaire, accès.
- **Les scènes vivent dans les lieux** (remplace les salons).
- Qui est présent dans le lieu (persos actuellement là).
- Lieux privés (maison d'un perso, QG d'une faction) avec contrôle d'accès.
- Lieux cachés (découverts par exploration ou indice).
- Lieux temporaires (camp, tente, lieu d'événement).
- Lieux détruits / modifiés par les événements (avant / après).
- Propriété : acheter, louer, construire, aménager un lieu.

### 7.2 Carte
- Carte interactive (image uploadée par le MJ + zones cliquables).
- Plusieurs niveaux de zoom / plusieurs cartes (monde, ville, donjon).
- Carte à hexagones ou cases pour les univers stratégiques.
- Brouillard de guerre (zones inconnues).
- Position des persos sur la carte (publique ou non).
- Territoires de factions colorés.
- Points d'intérêt, ressources, dangers.
- Carte tactique de combat (grille, tokens) optionnelle.
- Éditeur de carte simple intégré, ou import (Inkarnate, Wonderdraft, Dungeondraft, image libre).

### 7.3 Déplacements
- Se déplacer prend du temps (distance × moyen de transport).
- Moyens de transport (à pied, cheval, train, vaisseau, téléportation).
- Rencontres aléatoires en route.
- Coût de voyage.
- Restrictions : frontières, laissez-passer, zones interdites.
- Un perso ne peut être que dans un lieu à la fois (cohérence), avec exception pour les flashbacks.

---

## 8. Temps et temporalité

- **Horloge de l'univers** : date in-game, saisons, jour/nuit.
- Ratio temps réel / temps in-game configurable (1 jour réel = 1 semaine in-game), ou temps manuel avancé par le MJ.
- Calendrier personnalisé (mois, jours, fêtes de l'univers).
- Chaque scène est datée in-game.
- Gestion des **scènes asynchrones** : une scène peut se dérouler « il y a 3 jours in-game » sans casser la chronologie.
- Flashbacks et scènes de passé clairement marqués.
- Frise chronologique de l'univers (événements majeurs).
- Frise chronologique par perso.
- Âge des persos qui évolue avec le temps in-game.
- Météo (aléatoire, saisonnière ou fixée par le MJ), avec effets éventuels.
- Événements récurrents liés au calendrier (fête annuelle, examen semestriel).
- Ellipses / sauts temporels (timeskip de 2 ans) avec phase de mise à jour des fiches.
- Détection d'incohérences temporelles (perso à deux endroits au même moment in-game).
- Cycles : lune, marées, éclipses avec effets sur les pouvoirs.
- Temps de récupération (blessure guérie en 5 jours in-game).
- Durée des actions de fond (entraînement, construction, voyage, craft).

---

## 9. Dés, hasard et résolution d'actions

- Lanceur de dés intégré au message (`/roll 2d6+3`), résultat infalsifiable et visible.
- Jets liés aux stats (« jet de Ninjutsu » lit l'attribut de la fiche).
- Jets secrets (visibles du MJ seulement).
- Jets opposés (attaque vs esquive).
- Avantage / désavantage, relances, réussites critiques et échecs critiques.
- Tables aléatoires définies par le MJ (rencontres, butin, météo, rumeurs).
- Tirage de cartes (deck personnalisé, tarot, cartes à jouer).
- Pile ou face, roulette, loterie.
- Système sans dés : comparaison de stats, mise de ressources, décision MJ.
- Système narratif : succès / succès avec coût / échec (style PbtA).
- Jets de groupe.
- Historique et statistiques de jets (détection de chance anormale… ou juste pour rire).
- Modificateurs contextuels (blessure −2, terrain +1).
- Points de destin / d'héroïsme pour relancer ou modifier un résultat.

---

## 10. Combat

### 10.1 Modes
- **Combat narratif** : pas de chiffres, arbitrage MJ ou accord des joueurs.
- **Combat semi-automatique** : chaque post déclare une action, le système applique coûts et dégâts.
- **Combat tactique** : initiative, tours, grille, portées.
- **Combat par stats comparées** (le plus haut gagne avec modificateurs).
- Combat PvP avec consentement obligatoire ou non, selon l'univers.
- Combat PvE contre PNJ (contrôlés par MJ ou IA).
- Duels arbitrés (un arbitre désigné, staff ou joueur de confiance).

### 10.2 Mécaniques
- Jauges : PV, énergie (chakra/mana/endurance), moral.
- Coût des techniques, temps de recharge, limites par combat.
- Techniques déclarées depuis la fiche (on ne peut utiliser que ce qu'on a appris).
- Résistances, faiblesses, affinités élémentaires (pierre-feuille-ciseaux d'éléments).
- Statuts : saignement, paralysie, illusion, brûlure, poison, étourdissement.
- Blessures localisées et séquelles durables (perte d'un œil, cicatrice).
- Combos et techniques en équipe.
- Contre-attaques et réactions hors tour.
- Fuite, reddition, capture.
- Mort : permadeath, mort avec consentement seulement, coma, résurrection possible selon l'univers.
- Butin et XP en fin de combat.
- Calcul automatique de la portée / zone d'effet sur carte tactique.
- **Anti-godmodding** : le système empêche d'infliger des effets non déclarés ou non autorisés (« je le touche forcément »).
- Fenêtre de réponse pour la cible avant résolution.
- Récap de combat (journal des actions, dégâts, résultats).
- Simulateur de combat pour tester l'équilibrage.
- Batailles de masse (armées, unités abstraites) pour les guerres de factions.
- Combat de véhicules / vaisseaux / montures.

---

## 11. Progression, compétences et pouvoirs

- XP par post, par mot, par scène terminée, par mission, par événement, ou attribution manuelle MJ.
- Plafond d'XP par semaine (anti-spam).
- Niveaux / rangs (Genin → Chūnin → Jōnin style, ou Novice → Maître).
- Examens de promotion (scène spéciale arbitrée).
- Arbre de compétences / de techniques configurable.
- Prérequis (niveau, stat, élément, maître, objet).
- **Apprentissage auprès d'un maître** (un perso ou PNJ enseigne une technique, scène d'entraînement requise).
- Entraînement en fond (temps in-game + coût).
- Points à répartir à chaque niveau.
- Techniques créées par les joueurs, soumises à validation du staff.
- Raretés de pouvoirs (commun, rare, légendaire, unique dans l'univers).
- Pouvoirs héréditaires (liés au clan / sang).
- Éveil de pouvoir via événement narratif.
- Perte de pouvoir / malédictions / sceaux.
- Métiers et compétences non-combat (forge, médecine, diplomatie, cuisine, hacking).
- Réputation comme forme de progression (voir §14).
- Titres et surnoms gagnés.
- Progression narrative sans chiffres (jalons d'histoire validés par le MJ).
- Respec / réinitialisation (payante en jeu, ou limitée).

---

## 12. Économie, objets, boutiques et artisanat

### 12.1 Monnaie
- Une ou plusieurs monnaies (or, ryō, crédits, monnaie de faction, monnaie noire).
- Revenus : salaire de rang, missions, métier, rente, activité (posts), événements.
- Taxes, impôts de faction, dîme.
- Banque, prêts, intérêts, dettes.
- Transferts entre persos (avec journal, et règles anti-abus multi-persos).
- Inflation contrôlée par le MJ, tableau de bord économique.
- Change entre monnaies.

### 12.2 Objets et inventaire
- Catalogue d'objets défini par le MJ (nom, image, description, rareté, prix, poids, effets, stats).
- Inventaire par perso, avec poids / slots limites.
- Équipement porté (arme, armure, accessoires) qui modifie les stats.
- Consommables (potions, pilules, munitions) avec effets automatiques.
- Objets uniques / légendaires (un seul exemplaire dans l'univers, avec historique des propriétaires).
- Objets dégradables / à réparer.
- Objets cachés sur soi (fouille possible).
- Coffres, entrepôts, inventaire de faction.
- Donner, échanger, voler (avec jet), perdre, détruire un objet.

### 12.3 Boutiques
- **Boutiques natives** créées en 2 clics par le MJ [Discord : bots de shop pénibles].
- Boutique liée à un lieu (il faut y être pour acheter).
- Stock limité, réapprovisionnement périodique.
- Prix dynamiques (offre/demande, réputation, marchandage par jet).
- Boutiques tenues par des joueurs (le perso marchand fixe ses prix).
- Marché noir (accès conditionné).
- Hôtel des ventes / enchères entre joueurs.
- Commandes spéciales (objet sur mesure livré après X jours in-game).
- Soldes / événements marchands.

### 12.4 Artisanat et ressources
- Recettes (ingrédients + compétence + temps → objet).
- Récolte de ressources dans certains lieux.
- Qualité variable selon le jet / le niveau.
- Commandes entre joueurs (le forgeron fabrique pour un autre).
- Propriétés : ferme, mine, commerce qui produisent des revenus.

---

## 13. Factions, organisations et politique

### 13.1 Factions
- Factions configurables : village, clan, guilde, gang, maison noble, corporation, église, organisation secrète.
- Hiérarchie de rangs et permissions internes (chef, conseillers, membres, recrues).
- Candidature / invitation pour rejoindre une faction.
- Factions secrètes (appartenance cachée, double appartenance d'espion).
- QG, trésorerie, inventaire commun, territoire.
- Canal privé de faction (scènes internes, annonces).
- Missions de faction.
- Réputation et relations entre factions (allié, neutre, tension, guerre).
- Traités, alliances, pactes signés en jeu.
- Score de puissance / influence de faction.
- Faction contrôlée par le staff ou par des joueurs.

### 13.2 Politique et pouvoir
- Élections, votes, référendums in-game.
- Conseils et assemblées (scène spéciale avec ordre de parole).
- Lois de faction / de ville qui ont un effet (taxe, couvre-feu, interdiction d'objet).
- Coups d'État, trahisons, successions.
- Diplomatie : ambassades, négociations, ultimatums.
- Espionnage : infiltration, fausses identités, informations volées.
- Propagande / opinion publique (jauge de popularité d'un dirigeant).
- Guerres de territoire (contrôle de zones sur la carte, sièges).
- Ressources stratégiques par territoire.
- Tour politique périodique (style jeu de plateau asynchrone) : chaque faction donne ses ordres, le MJ résout.

---

## 14. Relations sociales, réputation et romance

- Relations entre persos : ami, rival, mentor, élève, famille, amour, ennemi, inconnu, personnalisable.
- Relation unilatérale ou mutuelle (A déteste B, B ne le sait pas).
- Jauge d'affinité optionnelle qui évolue (manuellement ou via interactions).
- Graphe de relations visuel (toile de l'univers, filtrable par faction).
- Arbre généalogique (familles, clans, adoptions, mariages, enfants).
- Mariage, fiançailles, divorces en jeu avec cérémonie.
- Enfants de persos joués par d'autres joueurs (recrutement ciblé « on cherche quelqu'un pour jouer le fils de… »).
- **Romance** : consentement des deux joueurs requis, niveau de contenu, fondu au noir (fade to black) automatique ou manuel.
- Réputation par perso : globale, par faction, par lieu (héros ici, criminel là-bas).
- Notoriété (connu / inconnu) : un inconnu n'est pas reconnu par les PNJ.
- Primes sur la tête, avis de recherche.
- Rumeurs : un joueur lance une rumeur, elle se propage (et se déforme ?).
- Dettes de vie, serments, promesses suivies par le système.
- « Recherche de RP » : un joueur poste une demande de partenaire (lien, type de scène, dispos).
- Matchmaking de RP (proposer des partenaires compatibles par dispo, style, thèmes).
- Liens prédéfinis (« Mon perso cherche un frère aîné disparu »).

---

## 15. Enquête, mystère et information

- **Indices** : objets d'information découvrables, stockés dans un carnet par perso.
- Carnet d'enquête : notes, indices, suspects, tableau en liège avec fils rouges.
- Connaissances par perso (le perso A sait que X est un espion, le perso B non) : gestion du savoir IC vs HRP.
- Indices cachés dans des lieux (fouille avec jet).
- Interrogatoires (jets sociaux, PNJ qui mentent).
- Secrets à révéler par conditions (un secret se révèle si 3 indices trouvés).
- Partage d'information entre persos (transfert d'indice).
- Enquêtes scénarisées par le MJ avec solution cachée et validation de la déduction.
- Mystères de type murder party asynchrones.
- Documents codés / énigmes à résoudre par les joueurs (vraies énigmes).
- Information fausse / désinformation.
- Réseaux d'informateurs (PNJ qui rapportent des infos contre paiement).
- Détection de métagaming : rappeler qu'un perso ne peut pas savoir quelque chose.

---

## 16. Quêtes, missions et événements

### 16.1 Missions
- Tableau de missions (rangs D/C/B/A/S ou difficulté libre).
- Missions créées par le MJ, par des joueurs (demandes de PNJ), ou par l'IA.
- Conditions d'accès (rang, faction, groupe minimum).
- Prise de mission en groupe, chef d'équipe.
- Objectifs, étapes, échéance in-game.
- Récompenses (argent, XP, objets, réputation).
- Rapport de mission obligatoire en fin.
- Missions à embranchements (choix qui changent l'issue).
- Missions solo avec MJ assigné (ou MJ IA).
- Missions récurrentes / journalières (pour maintenir l'activité).
- Échec possible et conséquences.

### 16.2 Événements
- Événements globaux (invasion, tournoi, fête, catastrophe, guerre).
- Calendrier des événements HRP (date réelle) et IC (date in-game).
- Inscriptions aux événements.
- Tournois avec arbres (bracket) automatiques.
- Arcs narratifs saisonniers (une intrigue principale par saison).
- Événements déclenchés par seuils (si la réputation de la ville tombe sous X → émeute).
- Événements surprises (le MJ déclenche un raid en direct).
- Récompenses d'événement exclusives (titres, objets cosmétiques).
- Votes des joueurs pour choisir le prochain arc.
- Conséquences permanentes des événements sur le monde.

---

## 17. Monde vivant et sandbox

- Le monde évolue même sans joueurs (simulation légère : économie, PNJ, factions).
- Actions de fond (downtime) : entre deux scènes, le joueur déclare ce que fait son perso (s'entraîner, travailler, enquêter) et reçoit un résultat.
- Construction : bâtiments, commerces, bases, vaisseaux.
- Joueurs qui créent du contenu (lieux, PNJ, objets) soumis à validation.
- Écosystème : faune, ressources qui se régénèrent.
- Crises aléatoires générées (épidémie, pénurie, monstre).
- Gazette automatique qui résume ce qui s'est passé dans le monde cette semaine.
- Indicateurs du monde (prospérité, criminalité, tension) visibles sur un tableau.
- Mode « bac à sable » sans scénario imposé vs mode « campagne » dirigée par un MJ.
- Survie : faim, soif, fatigue, température (optionnel, pour post-apo / survie).

---

## 18. Lore, wiki et mémoire de l'univers

- **Wiki intégré** : pages lore, histoire, géographie, peuples, magie, chronologie.
- Pages auto-générées pour chaque perso, lieu, faction, objet, événement.
- Liens croisés automatiques (citer un lieu dans un post crée un lien vers sa page).
- Lore public / lore secret / lore découvrable (une page se débloque quand le perso apprend l'info).
- Versionning des pages, contributions des joueurs validées par le staff.
- Canon officiel vs headcanon des joueurs.
- Glossaire (termes de l'univers avec infobulle partout).
- Recherche plein texte dans tout l'univers (posts, wiki, fiches).
- « Que s'est-il passé ? » : chronique de l'univers alimentée par les scènes terminées.
- Guide du nouveau joueur généré à partir du wiki.
- Import de lore existant (Google Docs, Notion, fichiers texte, ancien forum).

---

## 19. PNJ

- PNJ créés par le MJ avec fiche (comme un perso).
- PNJ jouables par des joueurs autorisés (PNJ « confiés »).
- PNJ récurrents vs PNJ jetables générés à la volée.
- Générateur de PNJ (nom, apparence, caractère, motivation) adapté à l'univers.
- PNJ marchands, quêteurs, informateurs, ennemis, mentors.
- Mémoire des PNJ (le tavernier se souvient du perso).
- Agenda des PNJ (où ils sont à quelle heure in-game).
- Relations PNJ ↔ persos (affinité qui évolue).
- PNJ contrôlés par l'IA (voir §20).
- Bestiaire (monstres, créatures, invocations).

---

## 20. Intelligence artificielle

> Principe : l'IA est en **couches optionnelles**, activables par univers et par joueur. Elle assiste, elle ne remplace pas les humains (sauf si l'univers le veut). Ce qu'elle écrit est toujours identifiable comme IA.

### 20.1 PNJ IA
- PNJ joués par l'IA à partir de leur fiche, du lore et de la mémoire.
- Le PNJ IA répond dans une scène quand on lui parle (ou sur un tag).
- Personnalité, secrets, objectifs du PNJ respectés (il peut mentir, refuser).
- Le PNJ IA peut déclencher des mécaniques (vendre, donner une mission, attaquer) dans les limites fixées par le MJ.
- Validation MJ avant publication (mode « suggestion ») ou publication directe (mode « autonome »).
- Plusieurs PNJ IA dans la même scène.
- Mémoire long terme par PNJ.

### 20.2 Narrateur / MJ assistant
- L'IA décrit l'environnement, les conséquences d'actions, l'ambiance.
- MJ IA pour des missions solo ou petits groupes quand aucun MJ humain n'est dispo.
- Arbitrage de combat assisté (l'IA propose une résolution, le MJ valide).
- Génération de rebondissements, complications, rencontres.
- Relance d'une scène qui stagne (« un bruit retentit dans la ruelle… »).
- Préparation de session pour le MJ (proposer un arc, des PNJ, des enjeux).
- Résolution des actions de fond (downtime) en texte.

### 20.3 Aide à l'écriture (côté joueur)
- **Allonger / enrichir** un post trop court (en gardant le style du joueur).
- Reformuler, corriger orthographe et grammaire, changer le ton.
- Suggestions de réponse (« 3 idées de ce que ton perso pourrait faire »).
- Rappel du contexte de la scène (« résume-moi ce qui s'est passé depuis mon dernier post »).
- Vérifier la cohérence avec la fiche (« ton perso n'a pas cette technique »).
- Aide à rédiger sa fiche (proposer une histoire à partir de mots-clés, sans écrire à la place si le MJ l'interdit).
- Traduction (RP multilingue).
- Garder la voix du perso (style d'écriture mémorisé par perso).
- Niveau d'assistance réglable par le MJ (interdit, correction seule, suggestions, rédaction).
- Marquage transparent des posts assistés par IA (optionnel, choix de l'univers).

### 20.4 Relance et rythme
- Relance automatique des joueurs en retard (message personnalisé).
- Détection de scènes mortes et proposition de clôture ou de relance.
- Résumé « pendant ton absence » à chaque retour.
- Proposer à un joueur inactif de passer son tour (l'IA joue son perso de façon minimale avec son accord).

### 20.5 Modération IA
- Détection de contenu interdit selon les règles de l'univers (gore, sexuel, harcèlement).
- Détection de godmodding / powergaming (« action non autorisée par la fiche »).
- Détection de métagaming (perso qui utilise une info qu'il ne peut pas connaître).
- Détection de doubles comptes / multi-persos abusifs (patterns de style, d'horaires).
- Détection de plagiat (fiche copiée d'un autre site).
- Signalement au staff, jamais de sanction automatique sans humain (ou configurable).
- Aide au tri des signalements.

### 20.6 Lore et mémoire
- Assistant lore : « Qui est le chef du clan X ? » répond en citant le wiki.
- Mémoire de l'univers (RAG sur wiki + scènes terminées).
- Génération de pages wiki à partir des scènes (« Bataille du pont » créée automatiquement, validée par le staff).
- Détection d'incohérences de lore entre posts et wiki.
- Résumés automatiques : par scène, par arc, par perso, hebdo de l'univers.

### 20.7 Génération de contenu
- Génération d'images (avatar de perso, lieux, objets) avec style cohérent par univers.
- Génération de cartes.
- Génération de PNJ, objets, missions, rumeurs, noms, tables aléatoires.
- Génération de musique d'ambiance / voix des PNJ (TTS).
- Création d'univers assistée (« crée-moi un monde post-apo avec 4 factions »).

### 20.8 Contrôle et coûts
- Quotas d'IA par univers / par joueur.
- Choix du niveau de modèle (rapide et pas cher vs qualitatif).
- Clé API personnelle possible (BYOK).
- Journal de tout ce que l'IA a généré.
- Prompts / personnalité du narrateur configurables par le MJ.
- Opt-out : un joueur peut refuser que ses textes servent de contexte à l'IA.

---

## 21. Outils MJ et staff

- **Tableau de bord staff** : candidatures en attente, signalements, scènes actives, joueurs inactifs, économie.
- Rôles de staff configurables (admin, MJ, modérateur, valideur, animateur, wiki-éditeur) avec permissions fines.
- Mode « MJ » : poster comme narrateur, comme n'importe quel PNJ, ou comme « Le Monde ».
- Écran de MJ : notes privées, secrets, plans d'arc, PNJ prêts.
- Intervenir dans une scène (posts de narration, ajout d'événement, jets secrets).
- Donner / retirer argent, objets, XP, statuts, en masse si besoin.
- Journal d'audit de toutes les actions staff.
- Notes staff sur les joueurs (avertissements, historique).
- Planning des MJ (qui anime quoi, quand).
- Attribution de MJ à une mission / scène.
- Statistiques : activité par joueur, par perso, par lieu, posts par jour, rétention.
- Détection d'inactivité et procédure (avertissement → pause → archivage du perso).
- Messages d'annonce globaux (IC et HRP).
- Sondages staff et joueurs.
- Prévisualiser l'univers « comme un joueur ».
- Environnement de test / bac à sable pour tester une mécanique avant de l'activer.
- Import depuis Discord (archives de salons, fiches) pour migrer un RP existant.
- Outils d'équilibrage (comparer la puissance des persos, voir les extrêmes).
- Gestion des événements (création, inscriptions, résultats).
- Délégation : un joueur de confiance devient MJ d'une mission.

---

## 22. Modération, sécurité et consentement

- Règles de contenu par univers (niveau de violence, sexualité, thèmes sensibles).
- Vérification d'âge pour les univers 18+.
- **Lignes et voiles** (lines & veils) : chaque joueur déclare ce qu'il refuse totalement et ce qui doit rester hors champ.
- Avertissements de contenu par scène.
- Bouton « carte X » / pause : stopper une scène sans justification.
- Consentement explicite pour : mort du perso, blessure grave, romance, contenu sombre.
- Signalement de post, de joueur, de scène.
- Bloquer / masquer un joueur (ses persos n'apparaissent plus pour moi).
- Sanctions : avertissement, mute, retrait de scène, suspension de perso, ban.
- Appel des sanctions.
- Protection anti-harcèlement HRP et IC (harcèlement via le perso).
- Anti-spam, anti-flood, captcha à l'inscription.
- Protection des mineurs (pas de romance si mineur, séparation des univers 18+).
- Gestion des conflits HRP (médiation staff, ticket).
- Règles de PvP (consentement, zones safe).

---

## 23. Communauté et hors-RP (HRP)

- Espace HRP séparé du RP (chat général, annonces, suggestions, aide).
- Discussions HRP attachées à une scène (« coulisses » de la scène, pour se coordonner).
- Messages privés entre joueurs.
- Statut de présence (en ligne, dispo pour RP, occupé).
- Calendrier de disponibilités des joueurs (« qui est dispo ce soir pour une scène ? »).
- Boîte à suggestions avec votes.
- FAQ, tutoriels, guide d'accueil interactif.
- Fan art, galerie communautaire.
- Concours d'écriture / de fan art.
- Profils de joueurs avec citations préférées.
- Système de « kudos » / remerciements entre joueurs pour une belle scène.
- Mentorat des nouveaux.
- Intégration vocale optionnelle (pour sessions live).

---

## 24. Notifications, rythme et rétention

- Notifications : c'est ton tour, mention, réponse dans ta scène, validation de fiche, message privé, événement.
- Canaux : in-app, email, push mobile (PWA), Discord (webhook / bot), digest quotidien/hebdo.
- Réglages fins par type et par scène (mute).
- Heures calmes.
- File « à répondre » : liste des scènes où c'est à moi d'écrire, triée par urgence.
- Indicateur « X est en train d'écrire » (en mode live).
- Rappels de délai de réponse.
- Résumé « depuis ta dernière visite ».
- Séries / objectifs d'activité (optionnels, sans pression).
- Gestion des absences (déclarer une absence, scènes mises en pause automatiquement).
- Retour en douceur après une longue absence (récap, scènes en cours).

---

## 25. Médias, ambiance et immersion

- Avatars, bannières, images dans les posts.
- Thèmes visuels par univers (polices, couleurs, fonds) et par lieu.
- Musique / ambiance sonore par lieu ou scène (playlist, intégration Spotify/YouTube).
- Effets visuels par contexte (pluie, nuit, combat).
- Mode lecture « livre » d'une scène terminée (mise en page roman).
- Cartes de survol (hover cards) sur persos, objets, lieux.
- Emojis / stickers propres à l'univers.
- Voix (TTS) pour lire les posts ou faire parler les PNJ.
- Galerie d'images par perso et par univers.
- Écrans d'intro / cinématiques textuelles pour les événements.
- Ambiance « immersion » : masquer toute l'interface HRP pendant qu'on lit.

---

## 26. Gamification et méta-jeu

- Succès / badges HRP (100 posts, 1ère mission, 1 an d'ancienneté).
- Classements optionnels (activité, richesse, puissance), désactivables.
- Récompenses d'activité (points convertibles en slots de perso, cosmétiques, avantages).
- Monnaie HRP distincte de la monnaie IC (points de participation).
- « Post de la semaine » élu par les joueurs.
- Saisons avec récompenses.
- Quêtes HRP (« participe à 3 scènes avec des nouveaux »).
- Attention à ne pas pousser à la quantité au détriment de la qualité (à prévoir dans la conception).

---

## 27. Archives, export et mémoire des joueurs

- Archives des scènes terminées, consultables et recherchables.
- Export d'une scène / d'un perso / d'un univers (Markdown, PDF, EPUB, JSON).
- « Livre du perso » : compilation de toutes ses scènes en ebook.
- Sauvegardes automatiques de l'univers.
- Statistiques personnelles (mots écrits, scènes, persos croisés).
- Rétrospective annuelle (style « Wrapped »).
- Conserver un perso même si l'univers ferme (export portable).

---

## 28. Intégrations externes

- Bot Discord compagnon : notifications, annonces, lien vers les scènes, poster depuis Discord.
- Import depuis Discord / Tupperbox (persos, avatars).
- Connexion via Discord (OAuth).
- Import de fiches depuis Google Docs / forums (Forumactif etc.).
- Webhooks sortants pour les MJ techniques.
- API publique pour bots et outils tiers.
- Intégrations musique (Spotify / YouTube) pour ambiance.
- Intégration calendrier (ICS) pour les événements.
- Plugins / scripts personnalisés par univers (sandboxés) pour les MJ avancés.

---

## 29. Accessibilité, langues et confort

- Responsive mobile / PWA installable (beaucoup de RP se fait sur téléphone).
- Application mobile native (plus tard).
- Mode sombre / clair, tailles de police, polices dyslexie.
- Lecteur d'écran compatible.
- Interface traduite (FR / EN d'abord, puis d'autres).
- Univers multilingues avec traduction des posts.
- Raccourcis clavier.
- Hors ligne : écrire un post sans réseau, envoi au retour.
- Faible bande passante.

---

## 30. Plateforme multi-serveurs et découverte

- Annuaire public des univers (genre, langue, activité, places dispo, niveau d'écriture attendu).
- Fiche de présentation d'univers (pitch, règles, captures).
- Recherche par tags (« ninja », « fantasy dark », « débutants bienvenus », « posts longs »).
- Avis / notes sur les univers.
- Univers « vitrines » officiels.
- Univers partenaires / crossovers entre univers (un perso visite un autre monde).
- Statistiques publiques d'activité (pour éviter les univers morts).
- Partenariats et pubs entre univers (comme les partenariats Discord).

---

## 31. Monétisation éventuelle

> À discuter, aucune obligation. L'idée est de savoir ce qui serait possible.

- Gratuit de base, avec limites raisonnables.
- Abonnement univers (pour le MJ) : plus de membres, plus de stockage, plus d'IA, domaine perso.
- Abonnement joueur : plus de persos globaux, cosmétiques, quota IA perso.
- Crédits IA à l'usage (l'IA coûte de l'argent, c'est le poste principal).
- BYOK (le MJ apporte sa clé d'API IA).
- Marketplace de templates / assets avec commission.
- Dons / pourboires aux MJ.
- Hébergement white-label pour communautés existantes.
- **Pas** de pay-to-win IC (règle de base à garder ?).
- Publicité (probablement à éviter).

---

## 32. Technique et architecture

> Pistes à évaluer, pas des décisions.

- Webapp temps réel (WebSockets) pour le mode live, et classique pour l'asynchrone.
- Modèle de données générique : « types d'entités » + « champs » définis par l'univers (schéma dynamique, JSON).
- Moteur de règles / formules sécurisé (expressions évaluées côté serveur).
- Système de permissions fin (RBAC par univers + par ressource).
- Stockage d'images (S3-like) + CDN, redimensionnement.
- Recherche plein texte (Postgres FTS, Meilisearch).
- Couche IA isolée (service séparé, file de tâches, quotas, cache).
- RAG : embeddings du wiki et des scènes par univers.
- Multi-tenant : chaque univers isolé.
- Journal d'événements (event sourcing ?) pour l'historique, les audits et le « replay ».
- PWA pour mobile + notifications push.
- Bot Discord séparé qui parle à l'API.
- Pistes de stack : Next.js / SvelteKit / Nuxt + Postgres + Redis, ou Supabase pour aller vite.
- Tests de charge pour les gros événements.
- Sauvegardes et restauration par univers.

---

## 33. Légal et données

- RGPD : export et suppression des données du joueur.
- Conditions d'utilisation, charte de contenu.
- Droits d'auteur : les textes appartiennent à leurs auteurs, licence d'affichage pour la plateforme.
- Univers basés sur des licences existantes (fan RP) : cadre à clarifier, pas d'assets officiels hébergés.
- Crédits des faceclaims / images.
- Âge minimum (13 ans ? 16 ans ?) et univers 18+ séparés.
- Données utilisées par l'IA : consentement, pas d'entraînement sur les textes des joueurs.

---

## 34. Idées folles / à creuser

- Univers persistants interconnectés (multivers) où les persos voyagent.
- Mode « livre dont vous êtes le héros » solo avec MJ IA.
- Replays animés d'une scène (comme un visual novel).
- Transformer une scène terminée en bande dessinée / visual novel avec images générées.
- Lecture audio d'une scène avec voix différentes par perso.
- Mode spectateur : des lecteurs suivent un RP comme un feuilleton, sans jouer.
- Votes du public qui influencent un événement.
- Économie réelle entre univers (non, probablement une mauvaise idée, à noter quand même).
- Persos IA « joueurs » pour peupler un univers qui démarre (clairement marqués comme IA).
- Ghost writer : l'IA joue ton perso pendant tes vacances selon tes consignes.
- Génération procédurale de donjons / zones à explorer.
- Mode jeu de société asynchrone (stratégie de factions sur carte, tour par semaine).
- Réalité alternative : « et si » — rejouer une scène avec une autre issue sans casser le canon.
- Héritage entre saisons d'univers (les descendants des persos de la saison 1).
- Événements synchronisés avec le réel (pleine lune réelle = pleine lune in-game).

---

## 35. Décisions prises (9 décembre 2026)

Réponses de Wire aux questions ouvertes :

1. **Cible du MVP** : un seul univers pour commencer (le RP d'origine). Le multi-univers viendra après, mais le modèle de données doit le permettre dès le départ.
2. **Asynchrone vs live** : les deux, comme sur Discord. Modèle hybride : un fil de scène persistant qui fonctionne en asynchrone, avec en plus du temps réel (posts qui arrivent en direct, présence, indicateur de frappe).
3. **Niveau de mécanique** : MVP minimal, puis on ajoute feature par feature.
4. **IA** : pas dans le MVP. On pense le produit sans IA ; l'IA arrivera en couches plus tard.
5. **Discord** : on remplace. L'app doit se suffire à elle-même (un bot compagnon reste possible plus tard, mais n'est pas un objectif).
6. **Mobile** : non tranché ; une interface responsive dès le MVP, PWA ensuite.
7. **Public visé** : les deux (communautés qui migrent et nouveaux joueurs).
8. **Modèle économique** : gratuit au début. Le coût de l'IA sera traité quand l'IA arrivera.
9. **Stack** : au choix de Claude, avec une exigence forte de **modularité**. Proposition dans [STACK.md](STACK.md).
10. **Nom** : **Kataru** (« raconter » en japonais) est retenu. Ancienne idée : SekaiVerse. Les autres propositions restent ci-dessous pour mémoire.

### Idées de noms

| Nom | Pourquoi |
|---|---|
| **Sekai** | Garde l'esprit de SekaiVerse (« monde » en japonais), en plus court |
| **Tessera** | Une tesselle, un morceau de mosaïque : chaque perso, chaque scène compose l'univers |
| **Lorekeep** | Le gardien du lore, parle directement aux rôlistes |
| **Mundi** | « Des mondes » en latin, court et neutre |
| **Inkarna** | Incarner + encre (l'écriture) |
| **Rōl** / **Rolio** | Court, direct, sonne comme une app |
| **Fablia** | Raconter des histoires ensemble |
| **Multiverso** | Un outil pour tous les univers |
| **Plume & Lame** | Écriture + combat, très RP francophone |
| **Hikari** / **Kaze** | Clin d'œil aux origines manga, mais moins universel |

À vérifier avant de choisir : nom de domaine libre, pas de marque existante dans le jeu / les apps, facile à prononcer en FR et en EN.

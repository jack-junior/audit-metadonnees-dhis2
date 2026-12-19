# Audit des métadonnées DHIS2

Extension Chrome en lecture seule pour contrôler la configuration d'une instance DHIS2 : indicateurs, éléments de données, groupes, visualisations, cartes et tableaux de bord. Rien n'est modifié dans DHIS2. Les valeurs de santé ne sont lues que si l'on évalue une règle de valeurs (comparaison de données agrégées, en lecture seule).

## Installation

1. Ouvrir `chrome://extensions` et activer le « Mode développeur ».
2. Cliquer sur « Charger l'extension non empaquetée » et choisir ce dossier.
3. Ouvrir DHIS2 (déjà connecté), actualiser la page. Un bouton « Audit métadonnées » apparaît en bas à droite, ou cliquer sur l'icône de l'extension.

## Mise à jour

Une bannière apparaît dans l'outil lorsqu'une nouvelle version est publiée.

1. Télécharger le fichier zip de la nouvelle version et l'extraire.
2. Copier tout son contenu dans le dossier actuel de l'extension, en remplaçant les fichiers existants. Ne pas changer ce dossier de place : l'extension serait considérée comme nouvelle et les règles enregistrées ne seraient plus retrouvées (exporter les règles en JSON par précaution).
3. Dans `chrome://extensions`, cliquer sur l'icône d'actualisation de la carte de l'extension.
4. Actualiser la page DHIS2.

## Onglets

- **Instantané** : lecture de la configuration (quelques minutes), enregistrement et chargement d'un fichier JSON.
- **Règles** : 36 contrôles de cohérence (doublons, références introuvables, objets orphelins, cohérence des types, pyramide sanitaire, nommage), activables séparément, préfixes autorisés, ajout de règles personnalisées, export et import.
- **Constats** : résultats par règle, par gravité, par type d'objet, par décision, recherche, export CSV. Chaque constat peut recevoir une décision (garder, remplacer, supprimer, renommer, corriger à la main, ignorer) et une remarque.
- **Dépendances** : liste d'indicateurs ou d'éléments de données (filtres, tri, recherche, liste repliable) et schéma des dépendances : amont, sélection, aval, tableaux de bord. Les objets du schéma sont cliquables ; export en SVG.
- Le rapport HTML des constats inclut les schémas. La case « Schémas » permet d'obtenir un fichier plus léger, sans schémas (les listes de dépendants restent incluses).
- **Recherche** : recherche par nom, code ou identifiant dans toutes les collections de l'instantané (indicateurs, groupes, éléments de données, formulaires, tableaux de bord, visualisations, catégories, etc.), avec filtre par type et export CSV.
- **Liste ciblée** : à partir d'un fichier CSV (export DHIS2 avec colonne « id », ou tableau avec colonne « ID indicateur ») ou d'identifiants collés, affiche pour chaque indicateur ses groupes d'indicateurs, ses dépendants directs et indirects et les tableaux de bord concernés. Export CSV de la synthèse et du détail.
- **Audit des éléments** (v0.5.0) : à partir d'une liste d'éléments de données (CSV ou identifiants collés), audit en cinq volets : 1 identité et doublons (noms proches, code partagé, formulaires), 2 succession entre éléments et ruptures de série, 3 disponibilité par période et par district, 4 complétude par formation (formations sans rapport), 5 validité (règles de l'extension, règles de validation DHIS2, règles du dictionnaire). Lecture seule (analytics). Rapport HTML et CSV.
- **Plan** : construit à partir des décisions saisies dans Constats. Simule les fusions de doublons et les suppressions sur une copie de l'instantané (objets modifiés, actions bloquées, constats résolus ou nouveaux) et produit la liste des étapes à réaliser dans DHIS2 (CSV), avec les remarques. Décisions exportables et importables.
- **Comparer** : différences entre deux instantanés (avant et après un nettoyage), export CSV.

## Limites

- Les usages externes à DHIS2 (Superset, applications tierces) ne sont pas visibles.
- Les objets que le serveur ne peut pas lire sont signalés dans l'onglet Instantané.
- L'outil ne corrige rien dans DHIS2 : le plan est une simulation et une liste d'étapes pour l'équipe.

## Fichiers

`manifest.json`, `background.js`, `content.js`, `src/engine.js` (analyse), `src/ui.js` (interface), `offline.html` (analyse d'un fichier sans DHIS2), `icons/`, `tests/`.

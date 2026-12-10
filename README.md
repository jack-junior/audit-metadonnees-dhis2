# Audit des métadonnées DHIS2

Extension Chrome en lecture seule pour contrôler la configuration d'une instance DHIS2 : indicateurs, éléments de données, groupes, visualisations, cartes et tableaux de bord. Aucune valeur de santé n'est lue et rien n'est modifié dans DHIS2.

## Installation

1. Ouvrir `chrome://extensions` et activer le « Mode développeur ».
2. Cliquer sur « Charger l'extension non empaquetée » et choisir ce dossier.
3. Ouvrir DHIS2 (déjà connecté), actualiser la page. Un bouton « Audit métadonnées » apparaît en bas à droite, ou cliquer sur l'icône de l'extension.

Après une mise à jour des fichiers : cliquer sur l'icône d'actualisation de la carte de l'extension dans `chrome://extensions`, puis actualiser la page DHIS2.

## Onglets

- **Instantané** : lecture de la configuration (quelques minutes), enregistrement et chargement d'un fichier JSON.
- **Règles** : 17 contrôles de cohérence (doublons, références introuvables, objets non utilisés, nommage), activables séparément, préfixes autorisés, ajout de règles personnalisées, export et import.
- **Constats** : résultats par règle, par gravité, par type d'objet, par décision, recherche, export CSV. Chaque constat peut recevoir une décision (garder, remplacer, supprimer, renommer, corriger à la main, ignorer) et une remarque.
- **Dépendances** : liste d'indicateurs ou d'éléments de données (filtres, tri, recherche, liste repliable) et schéma des dépendances : amont, sélection, aval, tableaux de bord. Les objets du schéma sont cliquables ; export en SVG.
- Le rapport HTML des constats inclut les schémas. La case « Schémas » permet d'obtenir un fichier plus léger, sans schémas (les listes de dépendants restent incluses).
- **Recherche** : recherche par nom, code ou identifiant dans toutes les collections de l'instantané (indicateurs, groupes, éléments de données, formulaires, tableaux de bord, visualisations, catégories, etc.), avec filtre par type et export CSV.
- **Liste ciblée** : à partir d'un fichier CSV (export DHIS2 avec colonne « id », ou tableau avec colonne « ID indicateur ») ou d'identifiants collés, affiche pour chaque indicateur ses groupes d'indicateurs, ses dépendants directs et indirects et les tableaux de bord concernés. Export CSV de la synthèse et du détail.
- **Plan** : construit à partir des décisions saisies dans Constats. Simule les fusions de doublons et les suppressions sur une copie de l'instantané (objets modifiés, actions bloquées, constats résolus ou nouveaux) et produit la liste des étapes à réaliser dans DHIS2 (CSV), avec les remarques. Décisions exportables et importables.
- **Comparer** : différences entre deux instantanés (avant et après un nettoyage), export CSV.

## Limites

- Les usages externes à DHIS2 (Superset, applications tierces) ne sont pas visibles.
- Les objets que le serveur ne peut pas lire sont signalés dans l'onglet Instantané.
- L'outil ne corrige rien dans DHIS2 : le plan est une simulation et une liste d'étapes pour l'équipe.

## Fichiers

`manifest.json`, `background.js`, `content.js`, `src/engine.js` (analyse), `src/ui.js` (interface), `offline.html` (analyse d'un fichier sans DHIS2), `icons/`, `tests/`.

## Installation

1. Télécharger le dossier de l'outil (bouton vert « Code », puis « Download ZIP », ou le zip de la dernière version dans « Releases ») et le décompresser.
2. Ouvrir `chrome://extensions`, activer le mode développeur, puis « Charger l'extension non empaquetée » et choisir le dossier décompressé (celui qui contient `manifest.json`).
3. Ouvrir DHIS2 : le bouton « Audit métadonnées » apparaît en bas à droite.

## Mises à jour

À l'ouverture du panneau, l'extension lit le fichier `version.json` de ce dépôt. Si une version plus récente existe, un bandeau indique les nouveautés et propose le téléchargement. L'installation reste manuelle : remplacer le dossier, puis recharger l'extension dans `chrome://extensions`.

Seul `version.json` est lu. Aucune donnée de DHIS2 n'est envoyée.

## Publier une nouvelle version (mainteneur)

1. Modifier la version dans `manifest.json` et `src/engine.js` (`DHA.VERSION`).
2. Lancer les tests : `node tests/test_engine.js`, `node tests/test_plan.js`, `node tests/test_cible.js`.
3. Mettre à jour `version.json` (numéro, date, nouveautés) dans le même commit.
4. Créer une « Release » GitHub avec le zip du dossier.

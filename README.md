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
- **Filtre par formulaire** (v0.5.1) : dans Constats, limite les constats à un formulaire (le formulaire, ses éléments, les indicateurs, règles de validation et prédicteurs qui les citent directement, les centres auxquels il est assigné). Dans Audit des éléments, « Charger ses éléments » prend tous les éléments numériques d'un formulaire.
- **Dataset** (v0.6.0) : lit les valeurs saisies d'un formulaire (une ligne par centre et par période), signale les valeurs douteuses (règles du dictionnaire, règles de validation de DHIS2, valeurs négatives, valeurs extrêmes pour le centre : z modifié > 3,5 et écart d'au moins 10 à la médiane, 8 valeurs au minimum). Pour chaque valeur signalée : garder, vider, remplacer par la médiane du centre (6 périodes avant et après) ou corriger avec un motif obligatoire. Sans décision, la valeur clean reste vide. Exports CSV : dataset complet (`__brut`, `__flag`, `__clean`), dataset clean seul, journal des actions, dictionnaire des colonnes. Les décisions ne sont pas gardées après la fermeture de la page : les enregistrer (JSON) puis les reprendre. Rien n'est corrigé dans DHIS2.
- **v0.6.1** : la colonne « Centre » affiche la formation sanitaire ; le service qui saisit (maternité, pédiatrie…) est rattaché à sa formation, qui compte une seule fois dans la complétude. Dataset : lecture en CSV, 3 requêtes à la fois, reprise automatique des réponses bloquées ; rapport des valeurs à vérifier par district (HTML imprimable et CSV) ; avertissement quand un contrôle échoue dans au moins 20 % des lignes.
- **v0.6.2** : audit des éléments en lecture directe, 3 requêtes à la fois, progression en mois lus avec temps restant, bouton « Arrêter et garder le partiel ». La lecture commence par les mois récents : arrêtée ou en échec, l'audit porte sur les mois récents lus en entier, et le dit.
- **v0.7.0** : onglet Dataset. Les lectures en échec sont reprises par petits paquets, puis à la demande (« Relire seulement les lectures en échec »). Résumé par contrôle (écarts, part des lignes, exemple, action sur tout le contrôle). Un contrôle non respecté dans au moins 20 % des lignes n'est pas appliqué tant qu'il n'est pas coché. Une borne non renseignée n'est plus comptée zéro. Quand un indice existe, seule la valeur la plus probablement fautive est signalée (heuristique, désactivable). Les valeurs seulement inhabituelles sont gardées dans clean et signalées. Valeurs triées par priorité.
- **Dépendances** : liste d'indicateurs ou d'éléments de données (filtres, tri, recherche, liste repliable) et schéma des dépendances : amont, sélection, aval, tableaux de bord. Les objets du schéma sont cliquables ; export en SVG.
- Le rapport HTML des constats inclut les schémas. La case « Schémas » permet d'obtenir un fichier plus léger, sans schémas (les listes de dépendants restent incluses).
- **Recherche** : recherche par nom, code ou identifiant dans toutes les collections de l'instantané (indicateurs, groupes, éléments de données, formulaires, tableaux de bord, visualisations, catégories, etc.), avec filtre par type et export CSV.
- **Liste ciblée** : à partir d'un fichier CSV (export DHIS2 avec colonne « id », ou tableau avec colonne « ID indicateur ») ou d'identifiants collés, affiche pour chaque indicateur ses groupes d'indicateurs, ses dépendants directs et indirects et les tableaux de bord concernés. Export CSV de la synthèse et du détail.
- **Fiabilité** (v0.4.0) : à partir d'une liste d'éléments de données (CSV ou identifiants collés), indique pour chacun s'il est signalé par une règle de l'audit, une règle de validation DHIS2 ou une règle du dictionnaire, évalue ces règles sur les données agrégées (lecture seule) et produit un rapport HTML et un CSV.
- **Plan** : construit à partir des décisions saisies dans Constats. Simule les fusions de doublons et les suppressions sur une copie de l'instantané (objets modifiés, actions bloquées, constats résolus ou nouveaux) et produit la liste des étapes à réaliser dans DHIS2 (CSV), avec les remarques. Décisions exportables et importables.
- **Comparer** : différences entre deux instantanés (avant et après un nettoyage), export CSV.

## Limites

- Les usages externes à DHIS2 (Superset, applications tierces) ne sont pas visibles.
- Les objets que le serveur ne peut pas lire sont signalés dans l'onglet Instantané.
- L'outil ne corrige rien dans DHIS2 : le plan est une simulation et une liste d'étapes pour l'équipe.

## Fichiers

`manifest.json`, `background.js`, `content.js`, `src/engine.js` (analyse), `src/ui.js` (interface), `offline.html` (analyse d'un fichier sans DHIS2), `icons/`, `tests/`.

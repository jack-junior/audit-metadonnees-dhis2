# Audit des métadonnées DHIS2

Extension Chrome en lecture seule pour contrôler la configuration d'une instance DHIS2 : indicateurs, éléments de données, groupes, visualisations, cartes et tableaux de bord. Rien n'est modifié dans DHIS2. Les valeurs de santé ne sont lues que si l'on évalue une règle de valeurs (comparaison de données agrégées, en lecture seule).

## Installation

1. Ouvrir `chrome://extensions` et activer le « Mode développeur ».
2. Cliquer sur « Charger l'extension non empaquetée » et choisir ce dossier.
3. Ouvrir DHIS2, se connecter, puis cliquer sur l'icône de l'extension dans la barre d'outils (l'épingler si elle est masquée). Sur les adresses habituelles de DHIS2 (« dhis-web- »), un bouton « Audit métadonnées » apparaît aussi en bas à droite.

## Ouverture et messages

L'outil ne dépend pas de l'adresse de DHIS2. Au clic, il interroge `api/system/info` sur le site ouvert et ne se charge que si la réponse est celle d'un DHIS2. Sinon, il affiche un message :

- **Connexion à DHIS2 nécessaire** : personne n'est connecté ou la session a expiré. Se connecter, puis cliquer de nouveau.
- **Accès refusé** : le compte n'a pas les droits suffisants.
- **DHIS2 n'a pas été reconnu** : la page ouverte n'est pas un DHIS2.
- **Le serveur ne répond pas correctement** : panne, réseau ou délai dépassé.
- **Page à actualiser** : l'extension a été mise à jour pendant que la page était ouverte.

Sur les pages internes du navigateur, aucun message ne peut être affiché : l'icône porte un « ! » et l'explication est dans son infobulle.

Autorisations : `activeTab` et `scripting` donnent accès à l'onglet ouvert, seulement après un clic sur l'icône ; `storage` garde les règles et préférences sur l'ordinateur.

## Mise à jour

Une bannière apparaît dans l'outil lorsqu'une nouvelle version est publiée. La page de mise à jour s'ouvre avec le bouton « Mettre à jour » de la bannière, ou par un clic droit sur l'icône de l'extension, puis « Options ».

**Une seule fois** : cliquer sur « Indiquer le dossier » et choisir le dossier de l'extension (celui qui contient `manifest.json`). « Afficher son emplacement » ouvre les détails de l'extension, où Chrome indique ce dossier. L'extension vérifie que c'est bien le dossier utilisé par Chrome, et pas une copie.

**Ensuite** : cliquer sur « Mettre à jour ». L'extension télécharge la nouvelle version, la vérifie, remplace ses fichiers et se recharge. Il reste à actualiser les pages DHIS2 ouvertes.

- Après un redémarrage, Chrome peut redemander l'accès au dossier : accepter, de préférence avec « Autoriser à chaque visite ».
- Chrome refuse les dossiers protégés (le Bureau, Documents ou Téléchargements eux-mêmes, Windows, Program Files). Un sous-dossier convient.
- Les fichiers ajoutés dans le dossier par la personne ne sont pas touchés. Un fichier de l'extension modifié à la main est remplacé.

### Vérifications

Rien n'est écrit avant la fin de ces contrôles : source fixe (`src/source.js`), taille et empreinte SHA-256 annoncées dans `version.json`, archive intacte, noms et types de fichiers attendus, même extension, version plus récente, version de Chrome suffisante, aucune nouvelle autorisation. Une version qui demande de nouvelles autorisations s'installe à la main.

Les nouveaux fichiers sont préparés à côté des anciens, puis remplacés, le manifeste en dernier, et relus. En cas d'échec, les anciens fichiers sont remis. Si Chrome est fermé pendant l'écriture, la page propose au retour de remettre l'ancienne version.

L'empreinte protège contre un fichier abîmé ou modifié en route. Elle ne protège pas contre une personne qui contrôlerait l'espace de publication, puisque l'annonce et le fichier s'y trouvent ensemble : l'accès à cet espace doit être protégé par une double authentification.

### À la main

1. Télécharger le fichier zip de la nouvelle version et l'extraire.
2. Copier tout son contenu dans le dossier actuel de l'extension, en remplaçant les fichiers existants. Ne pas changer ce dossier de place : l'extension serait considérée comme nouvelle et les règles enregistrées ne seraient plus retrouvées (exporter les règles en JSON par précaution).
3. Dans `chrome://extensions`, cliquer sur l'icône d'actualisation de la carte de l'extension.
4. Actualiser la page DHIS2.

### Publier une version

Déposer le zip dans `paquets/audit-metadonnees-dhis2-vX.Y.Z.zip` d'abord, puis `version.json` :

- `version`, `date`, `download`, `notes` ;
- `paquet` : `sha256` (empreinte du zip) et `taille` (en octets) ;
- `depuis` (facultatif) : version installée minimale pour la mise à jour automatique.

Ne jamais remplacer un zip déjà publié : publier un nouveau numéro.

## Onglets

- **Instantané** : lecture de la configuration (quelques minutes), enregistrement et chargement d'un fichier JSON.
- **Règles** : 36 contrôles de cohérence (doublons, références introuvables, objets orphelins, cohérence des types, pyramide sanitaire, nommage), activables séparément, préfixes autorisés, ajout de règles personnalisées, export et import.
- **Constats** : résultats par règle, par gravité, par type d'objet, par décision, recherche, export CSV. Chaque constat peut recevoir une décision (garder, remplacer, supprimer, renommer, corriger à la main, ignorer) et une remarque.
- **Filtre par formulaire** (v0.5.1) : dans Constats, limite les constats à un formulaire (le formulaire, ses éléments, les indicateurs, règles de validation et prédicteurs qui les citent directement, les centres auxquels il est assigné). Dans Audit des éléments, « Charger ses éléments » prend tous les éléments numériques d'un formulaire.
- **Dataset** (v0.6.0) : lit les valeurs saisies d'un formulaire (une ligne par centre et par période), signale les valeurs douteuses (règles du dictionnaire, règles de validation de DHIS2, valeurs négatives, valeurs extrêmes pour le centre : z modifié > 3,5 et écart d'au moins 10 à la médiane, 8 valeurs au minimum). Pour chaque valeur signalée : garder, vider, remplacer par la médiane du centre (6 périodes avant et après) ou corriger avec un motif obligatoire. Sans décision, la valeur clean reste vide. Exports CSV : dataset complet (`__brut`, `__flag`, `__clean`), dataset clean seul, journal des actions, dictionnaire des colonnes. Les décisions ne sont pas gardées après la fermeture de la page : les enregistrer (JSON) puis les reprendre. Rien n'est corrigé dans DHIS2.
- **v0.6.1** : la colonne « Centre » affiche la formation sanitaire ; le service qui saisit (maternité, pédiatrie…) est rattaché à sa formation, qui compte une seule fois dans la complétude. Dataset : lecture en CSV, 3 requêtes à la fois, reprise automatique des réponses bloquées ; rapport des valeurs à vérifier par district (HTML imprimable et CSV) ; avertissement quand un contrôle échoue dans au moins 20 % des lignes.
- **v0.6.2** : audit des éléments en lecture directe, 3 requêtes à la fois, progression en mois lus avec temps restant, bouton « Arrêter et garder le partiel ». La lecture commence par les mois récents : arrêtée ou en échec, l'audit porte sur les mois récents lus en entier, et le dit.
- **v0.7.0** : onglet Dataset. Les lectures en échec sont reprises par petits paquets, puis à la demande (« Relire seulement les lectures en échec »). Résumé par contrôle (écarts, part des lignes, exemple, action sur tout le contrôle). Un contrôle non respecté dans au moins 20 % des lignes n'est pas appliqué tant qu'il n'est pas coché. Une borne non renseignée n'est plus comptée zéro. Quand un indice existe, seule la valeur la plus probablement fautive est signalée (heuristique, désactivable). Les valeurs seulement inhabituelles sont gardées dans clean et signalées. Valeurs triées par priorité.
- **v0.7.1** : ouverture depuis l'icône sur tout DHIS2, quelle que soit son adresse ; messages clairs si la personne n'est pas connectée, si la session a expiré, si l'accès est refusé ou si la page n'est pas un DHIS2.
- **v0.8.0** : mise à jour d'un clic, l'extension remplace elle-même ses fichiers dans son dossier.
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

`manifest.json`, `background.js`, `content.js`, `src/page.js` (reconnaissance de DHIS2), `src/engine.js` (analyse), `src/ui.js` (interface), `maj.html`, `src/maj_page.js`, `src/maj.js`, `src/source.js` (mise à jour), `offline.html` (analyse d'un fichier sans DHIS2), `icons/`, `tests/`.

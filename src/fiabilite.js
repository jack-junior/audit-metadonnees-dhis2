/*
 * Audit des métadonnées DHIS2 - fiabilité d'une liste d'éléments de données (v0.4.0)
 * Entrée : une liste d'identifiants d'éléments de données.
 * Sortie : pour chaque élément, ce qui le signale (règles de l'audit, règles de validation
 * de DHIS2, règles du dictionnaire Excel), sans doublon, et l'action à confier à l'équipe DHIS2.
 * Lecture seule : aucune requête d'écriture.
 */
(function (g) {
  'use strict';
  const DHA = g.DHA || (g.DHA = {});

  /* ---------- catalogue des règles du dictionnaire (brouillon à valider) ---------- */
  const MAT = ['ZsSk8iBxTNA', 'CuxjtgqZYFI', 'zgIJ7OqzZQ0', 'WJSp9eiJsDE', 'jJGACeLMbGd', 'KQo5nKMh4vs', 'bwmLtGYa9SK', 'Fr4FemhAYpd'];
  const NEO = ['wKM1OEHJbtV', 'Z7JUg72gVk3', 'K0Mf1f2y3pE', 'ztd948XeLCg', 'TbeZQ38mTe9', 'hlAp89h75ac', 'Fblkucw2Mq6'];
  const ACC = ['MEG37j6VL4z', 'h51x8VPzLAU', 'SQRfN78X0pd', 'z7SxG1ZcwHh', 'tUPcOweyw9Z'];
  const S = (ids) => ids.map((i) => '#{' + i + '}').join('+');
  const E = (i) => '#{' + i + '}';
  const ACCOUCHEES = 'jAYzwdW328F', NV = 'vibKxuLKDHM', CPN1 = 'Otwf6t8LriB';

  // gravite : « nonfiable » (valeur impossible ou incohérente) ou « averifier » (peut être légitime)
  const CROSS = [
    { id: 'X01', nom: 'Décès maternels ≤ accouchées', g: S(MAT), op: '<=', d: E(ACCOUCHEES), gravite: 'averifier', note: "Des décès pendant la grossesse ou avant admission peuvent dépasser les accouchées d'une petite formation." },
    { id: 'X02', nom: 'Décès néonatals ≤ naissances vivantes', g: S(NEO), op: '<=', d: E(NV), gravite: 'nonfiable' },
    { id: 'X03', nom: 'Décès maternels notifiés ≤ décès maternels enregistrés', g: E('BHYf78Qiy2k'), op: '<=', d: S(MAT), gravite: 'nonfiable' },
    { id: 'X04', nom: 'Décès néonatals notifiés ≤ décès néonatals enregistrés', g: E('JYnNnTqjNQJ'), op: '<=', d: S(NEO), gravite: 'nonfiable' },
    { id: 'X05', nom: 'Décès maternels audités ≤ enregistrés', g: E('lYTVXhlDfJe'), op: '<=', d: S(MAT), gravite: 'nonfiable' },
    { id: 'X06', nom: 'Décès néonatals audités ≤ enregistrés', g: E('Xvj8e3Z08bA'), op: '<=', d: S(NEO), gravite: 'nonfiable' },
    { id: 'X07', nom: 'Accouchements ≤ naissances vivantes (tolérance 5 %)', g: S(ACC), op: '<=', d: '1.05*' + E(NV), gravite: 'averifier', note: "Grossesses multiples possibles ; l'Excel fixe 5 % comme écart suspect." },
    { id: 'X08', nom: 'Accouchements assistés ≤ total des accouchées', g: E('z7SxG1ZcwHh'), op: '<=', d: E(ACCOUCHEES), gravite: 'nonfiable' },
    { id: 'X11', nom: 'CPN avec plus de 4 contacts ≤ CPN1', g: E('qHcOJpFYXlI'), op: '<=', d: E(CPN1), gravite: 'nonfiable', note: 'Violation constatée dans 40 % des formations-mois en 2026 (Excel).' },
    { id: 'X12', nom: 'TPI (3 doses, plus de 3 doses) ≤ CPN1', g: E('QI6YOuTrKnr') + '+' + E('sCfqObokCeB'), op: '<=', d: E(CPN1), gravite: 'nonfiable' },
    { id: 'X13a', nom: 'Syphilis : femmes traitées ≤ femmes positives', g: E('x0nuUMoP3YW'), op: '<=', d: E('yp0MG3LK7Wk'), gravite: 'nonfiable' },
    { id: 'X13b', nom: 'Syphilis : femmes positives ≤ femmes testées', g: E('yp0MG3LK7Wk'), op: '<=', d: E('SuAHtB8cwqk'), gravite: 'nonfiable' },
    { id: 'X15', nom: 'CPN1 au 1er trimestre ≤ CPN1', g: E('b3VmsML6MLr'), op: '<=', d: E(CPN1), gravite: 'nonfiable' },
    { id: 'X16', nom: 'CPoN2 (42e jour) ≤ CPoN1 (8e jour)', g: E('pOR1FRjOCqw'), op: '<=', d: E('uQlwFZdVtZf'), gravite: 'nonfiable', note: 'Violation constatée dans ~27 % des formations-mois (Excel).' },
    { id: 'X17', nom: 'CPoN1 ≤ accouchées', g: E('uQlwFZdVtZf'), op: '<=', d: E(ACCOUCHEES), gravite: 'averifier', note: "L'Excel ajoute les naissances à domicile déclarées : élément non identifié, la règle peut sur-signaler." },
    { id: 'X18', nom: 'PF du post-partum immédiat ≤ accouchées', g: E('nxpVsaLbnfr'), op: '<=', d: E(ACCOUCHEES), gravite: 'nonfiable' },
    { id: 'X19', nom: 'PF post-abortum ≤ femmes reçues pour complications post-abortum', g: E('Y94N7qluxnR'), op: '<=', d: E('aGD4DzW3k21'), gravite: 'nonfiable', note: 'Dénominateur déduit du libellé : à confirmer.' },
    { id: 'X20', nom: 'Césariennes ≤ accouchées', g: E('Lm3EzUC0zMm'), op: '<=', d: E(ACCOUCHEES), gravite: 'nonfiable' },
    { id: 'X21', nom: 'Mort-nés de mères syphilitiques ≤ enfants nés de mères syphilitiques', g: E('Pqm3lN6ZzaA'), op: '<=', d: E('IQj7HxUDcBf'), gravite: 'nonfiable' },
    { id: 'X22', nom: 'Prophylaxie ≤ enfants nés de mères syphilitiques', g: E('LxVtb7qWoTy'), op: '<=', d: E('IQj7HxUDcBf'), gravite: 'nonfiable', note: 'Libellé tronqué dans le dictionnaire : vérifier l’élément.' },
    { id: 'X23', nom: 'Syphilis congénitale ≤ naissances vivantes', g: E('DHOrcHnGxWZ'), op: '<=', d: E(NV), gravite: 'nonfiable' },
    { id: 'X24', nom: 'Enfants traités (syphilis congénitale) ≤ enfants avec signes', g: E('hOMwTFKmYji'), op: '<=', d: E('DHOrcHnGxWZ'), gravite: 'nonfiable', note: 'Libellé tronqué : vérifier l’élément.' },
    { id: 'X25', nom: 'Partenaires traités ≤ partenaires positifs', g: E('LySRMjCuU4v'), op: '<=', d: E('qwyLsmq2JZh'), gravite: 'nonfiable', note: 'Libellé tronqué : vérifier l’élément.' },
    { id: 'X26', nom: 'Lits de néonatologie ≤ lits de maternité', g: E('wGJCMzajcSi'), op: '<=', d: E('DhNMBdyxLkz'), gravite: 'averifier', note: 'Formulaire annuel.' },
    { id: 'X27', nom: 'Femmes testées pour la syphilis ≤ CPN1', g: E('SuAHtB8cwqk'), op: '<=', d: E(CPN1), gravite: 'nonfiable', note: 'Cascade prénatale de l’Excel.' },
  ];
  const GENERIC = {
    G1: { nom: 'Complétude du rapportage', texte: 'Taux de rapportage du formulaire : ≥ 90 % fiable ; 80 à 90 % à vérifier ; < 80 % non fiable (90 % = seuil cité dans l’Excel comme OMS DQA, non vérifié ici).' },
    G2: { nom: 'Vide ou zéro', texte: 'Le zéro doit être distinguable du manquant (attribut « zéro significatif »).' },
    G3: { nom: 'Valeurs aberrantes', texte: 'Détection native DHIS2 (≥ 3 écarts-types ; z modifié > 3,5).' },
    G4: { nom: 'Rupture de série', texte: 'Rapport des moyennes avant/après > 2 ou < 0,5 sur 3 mois.' },
    G5: { nom: 'Valeurs impossibles', texte: 'Négatif, décimal pour un effectif, valeur sentinelle (999, -1) : analyse min-max native.' },
    G6: { nom: 'Doublons', texte: 'Unicité élément × mois × formation.' },
  };
  const EXCEL = {"elements":{"LDU7i6hx3rq":["G1","G2","G3","G4","G5","G6","M:Part des frais parmi les mort-nés"],"Rllv6FgjjQS":["G1","G2","G3","G4","G5","G6","M:Part des frais parmi les mort-nés"],"vibKxuLKDHM":["G1","G2","G3","G4","G5","G6","X07"],"lYTVXhlDfJe":["G1","G2","G3","G4","G5","G6","X05"],"ZsSk8iBxTNA":["G1","G2","G3","G4","G5","G6","X01"],"CuxjtgqZYFI":["G1","G2","G3","G4","G5","G6","X01"],"zgIJ7OqzZQ0":["G1","G2","G3","G4","G5","G6","X01"],"WJSp9eiJsDE":["G1","G2","G3","G4","G5","G6","X01"],"jJGACeLMbGd":["G1","G2","G3","G4","G5","G6","X01"],"KQo5nKMh4vs":["G1","G2","G3","G4","G5","G6","X01"],"bwmLtGYa9SK":["G1","G2","G3","G4","G5","G6","X01"],"Fr4FemhAYpd":["G1","G2","G3","G4","G5","G6","X01"],"MEG37j6VL4z":["G1","G2","G3","G4","G5","G6","X07"],"h51x8VPzLAU":["G1","G2","G3","G4","G5","G6","X07"],"SQRfN78X0pd":["G1","G2","G3","G4","G5","G6","X07"],"z7SxG1ZcwHh":["G1","G2","G3","G4","G5","G6","X08","X07"],"Lm3EzUC0zMm":["G1","G2","G3","G4","G5","G6","X20","M:Césarienne sans bloc"],"sWvc3f030Kn":["M:Année de projection et croissance","M:Cohérence entre niveaux","M:Cohérence entre dénominateurs","M:Première période valide"],"Otwf6t8LriB":["G1","G2","G3","G4","G5","G6","X11","X12","X15","X27"],"HHFGTxlf7kP":["M:Année de projection et croissance","M:Cohérence entre niveaux","M:Cohérence entre dénominateurs","M:Première période valide"],"wKM1OEHJbtV":["G1","G2","G3","G4","G5","G6","X02"],"Z7JUg72gVk3":["G1","G2","G3","G4","G5","G6","X02"],"K0Mf1f2y3pE":["G1","G2","G3","G4","G5","G6","X02"],"ztd948XeLCg":["G1","G2","G3","G4","G5","G6","X02"],"TbeZQ38mTe9":["G1","G2","G3","G4","G5","G6","X02"],"hlAp89h75ac":["G1","G2","G3","G4","G5","G6","X02"],"Fblkucw2Mq6":["G1","G2","G3","G4","G5","G6","X02"],"BHYf78Qiy2k":["G1","G2","G3","G4","G5","G6","X03","M:Série à partir de 2023"],"YcBA4RoXef7":["G1","G2","G3","G4","G5","G6"],"J3bbj8G4zc1":["G1","G2","G3","G4","G5","G6"],"fVBxTu5Dbiz":["G1","G2","G3","G4","G5","G6"],"iaCerr904uQ":["G1","G2","G3","G4","G5","G6"],"aGD4DzW3k21":["G1","G2","G3","G4","G5","G6"],"Xvj8e3Z08bA":["G1","G2","G3","G4","G5","G6","X06"],"Pqm3lN6ZzaA":["G1","G2","G3","G4","G5","G6","X21"],"IQj7HxUDcBf":["G1","G2","G3","G4","G5","G6","M:Cohérence avec les positives"],"nxpVsaLbnfr":["G1","G2","G3","G4","G5","G6","X18"],"jAYzwdW328F":["G1","G2","G3","G4","G5","G6"],"aIBevVa75FD":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"bxVOpIRfPp7":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"Byi984dbjO0":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"c1R7RMwf50a":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"D05khEg6MTS":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"EUbpZHFzxIB":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"GiMcj6sbIof":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"gKf5ZQ6lTze":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"hg0SJtijLC5":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"K3AqRq9XCYR":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"lvhGpQpGiYA":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"NMmMnWo3Da9":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"QWQPYK05Qbr":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"RkiWRRJmza3":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"SJYYzbnm07D":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"tFqmdv8phsm":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"VNFBYtpCTV5":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"x1HtNFaUtfg":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"X5H3Gl2g3hf":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"y5gmeIoWYGw":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"y9lmIRfYq4h":["G1","G2","G3","G4","G5","G6","M:Nouveaux cas ≤ utilisatrices totales"],"alQKBXq2qZ2":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"bNQfbqxBn2S":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"Br6ovdx7zp6":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"ca259i38L7P":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"DSNcqHLRbYm":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"fBepaTK5rpN":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"FXngj33WMsQ":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"i6YSEx3GXBb":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"kZBWZ8FD8HY":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"MSEdVih93QV":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"OVTOtDEFJGP":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"p5E0I8unzlb":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"pKeig5HToFg":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"QACZTqmeNkn":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"s9vg92RVGeU":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"v1HLb3cfx3M":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"abItoattF9a":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"DmRjXqDWaIL":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"DoAOZTWbbRm":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"DqtqJ0nIHOA":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"IBTETrqj33V":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"NQBfS1RfLhz":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"oK4H8Ln58mE":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"u3U8nwEgLdJ":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"UXW2htwsZe7":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"vZG69JCgh3v":["G1","G2","G3","G4","G5","G6","M:Coefficient CAP"],"b3VmsML6MLr":["G1","G2","G3","G4","G5","G6","X15"],"x0nuUMoP3YW":["G1","G2","G3","G4","G5","G6","X13a","X13b"],"yp0MG3LK7Wk":["G1","G2","G3","G4","G5","G6","X13a","X13b"],"qHcOJpFYXlI":["G1","G2","G3","G4","G5","G6","X11","M:Première période valide","M:Définition de l'élément"],"SuAHtB8cwqk":["G1","G2","G3","G4","G5","G6","X13a","X13b"],"QI6YOuTrKnr":["G1","G2","G3","G4","G5","G6","X12"],"sCfqObokCeB":["G1","G2","G3","G4","G5","G6","X12"],"tUPcOweyw9Z":["G1","G2","G3","G4","G5","G6","X07"],"cye6MgltaWk":["G1","G2","G3","G4","G5","G6","M:Stock de fin de mois"],"S5ziJV4JGrd":["G1","G2","G3","G4","G5","G6","M:Stock de fin de mois"],"pOR1FRjOCqw":["G1","G2","G3","G4","G5","G6","X16"],"uQlwFZdVtZf":["G1","G2","G3","G4","G5","G6","X17"],"bGFivBlBx1U":["G1","G2","G3","G4","G5","G6"],"jIfa0SItnuH":["G1","G2","G3","G4","G5","G6"],"Y94N7qluxnR":["G1","G2","G3","G4","G5","G6","X19"],"nodoR8dofFd":["G1","G2","G3","G4","G5","G6"],"zZxKYztPSv6":["G1","G2","G3","G4","G5","G6","M:Sorties MAS"],"Pf7dwTHzxNf":["G1","G2","G3","G4","G5","G6","M:Sorties MAS"],"TGLDjs75zsC":["G1","G2","G3","G4","G5","G6","M:Sorties MAS"],"r8Tu76io8Kv":["G1","G2","G3","G4","G5","G6","M:Sorties MAS"],"LRL072bgGvK":["G1","G2","G3","G4","G5","G6"],"XfbZBSgC2f6":["G1","G2","G3","G4","G5","G6"],"pKKMbySjWEf":["G1","G2","G3","G4","G5","G6"],"UfejlkbTDnc":["G1","G2","G3","G4","G5","G6"],"UsYbGsGigVv":["G1","G2","G3","G4","G5","G6"],"TPH8oPnKy0X":["G1","G2","G3","G4","G5","G6"],"wZ5kc4iwPkg":["G1","G2","G3","G4","G5","G6"],"jYoMk2Br9zX":["G1","G2","G3","G4","G5","G6"],"q320pggTgOz":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"RvkTsTb83ck":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"tdVlBrdoUj8":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"IqVbo2AD1Kd":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"f4PYAlVHHRI":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5","M:Charge par sage-femme"],"DhNMBdyxLkz":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"JYnNnTqjNQJ":["G1","G2","G3","G4","G5","G6","X04","M:Série à partir de 2023"],"eu0nsTFGkAz":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5","M:État fonctionnel renseigné"],"ruDxkZwmoGe":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5","M:État fonctionnel renseigné"],"YxgVTQXIRqB":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5","M:État fonctionnel renseigné"],"eZJFKqUw3Kp":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5","M:État fonctionnel renseigné"],"wGJCMzajcSi":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5","X26"],"Oz28iu7c59a":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"LCGPVTMaZiF":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"ggvRunNLWL5":["M:Complétude annuelle","M:Variation d'une année à l'autre","G5"],"DHOrcHnGxWZ":["G1","G2","G3","G4","G5","G6","X23"],"hOMwTFKmYji":["G1","G2","G3","G4","G5","G6","X24"],"EVLP94fQyY6":["G1","G2","G3","G4","G5","G6","M:Partenaires dépistés ≤ femmes positives"],"LySRMjCuU4v":["G1","G2","G3","G4","G5","G6","X25"],"qwyLsmq2JZh":["G1","G2","G3","G4","G5","G6"],"LxVtb7qWoTy":["G1","G2","G3","G4","G5","G6","X22"]},"manuelles":{"Part des frais parmi les mort-nés":{"ce":"Part de mort-nés frais entre 30 et 70 %","ou":"Calcul au district et à l'année","seuil":"Hors 30 à 70 %","si":"À vérifier (classification)"},"Césarienne sans bloc":{"ce":"Pas de césarienne dans une formation sans bloc opératoire déclaré","ou":"Croiser avec le formulaire équipement","seuil":"Toute césarienne sans bloc","si":"À vérifier"},"Année de projection et croissance":{"ce":"Population non figée d'une année à l'autre, croissance plausible, année de projection indiquée","ou":"Données démographiques DHIS2 : comparaison annuelle","seuil":"Écart > 10 % du rythme attendu","si":"À vérifier"},"Cohérence entre niveaux":{"ce":"Somme des communes = district (± 1 %), même découpage administratif que les données","ou":"Comparaison entre niveaux de la hiérarchie","seuil":"Écart > 1 %","si":"Non fiable au niveau concerné"},"Cohérence entre dénominateurs":{"ce":"Grossesses attendues, naissances attendues et moins d'un an cohérents entre eux","ou":"Comparaison des rapports entre populations","seuil":"Écart > 10 %","si":"À vérifier"},"Première période valide":{"ce":"Population utilisable comme dénominateur à partir de 2025 seulement (constat du dashboard)","ou":"Données démographiques : années disponibles","seuil":"Aucune valeur avant 2025","si":"Non disponible avant 2025"},"Série à partir de 2023":{"ce":"Aucune série avant janvier 2023","ou":"Data Visualizer","seuil":"Aucune valeur avant 2023","si":"Non disponible avant 2023"},"Cohérence avec les positives":{"ce":"Enfants nés de mères syphilitiques cohérents avec les femmes enceintes positives","ou":"Comparaison au district","seuil":"Écart important à fixer","si":"À vérifier"},"Nouveaux cas ≤ utilisatrices totales":{"ce":"Nouveaux cas PF ≤ utilisatrices totales de la méthode","ou":"Règle de validation","seuil":"Aucune violation","si":"À vérifier"},"Coefficient CAP":{"ce":"Le coefficient de conversion en couple-années protection appliqué par le dashboard correspond à celui du programme PF","ou":"Comparaison avec la définition nationale du CAP","seuil":"Coefficients identiques","si":"À vérifier"},"Définition de l'élément":{"ce":"« Plus de 4 contacts » ou « au moins 4 contacts » ? Vérifier le libellé et la définition du programme","ou":"Maintenance > Éléments de données","seuil":"Définition identique à l'indicateur","si":"À vérifier"},"Stock de fin de mois":{"ce":"Valeur de fin de mois, à ne pas additionner sur plusieurs mois ; valeur ≥ 0","ou":"Définition de l'élément et agrégation dans DHIS2","seuil":"Agrégation = dernière valeur","si":"Non fiable si sommé sur la période"},"Sorties MAS":{"ce":"Guéris + décès + abandons + non-répondants (+ transferts) = total des sorties, à ± 2 %","ou":"Règle de validation","seuil":"Écart > 2 %","si":"Non fiable"},"Complétude annuelle":{"ce":"Formulaire annuel (démographie, ressources humaines, équipement) rapporté par la formation pour l'année","ou":"Rapports > taux de rapportage du formulaire annuel","seuil":"≥ 90 %","si":"Non fiable sous le seuil"},"Variation d'une année à l'autre":{"ce":"Valeur très différente de l'année précédente pour une même formation (effectifs RH, lits, disponibilités)","ou":"Data Visualizer : comparaison annuelle","seuil":"Écart > 50 % (seuil proposé, à valider)","si":"À vérifier"},"Charge par sage-femme":{"ce":"Accouchements par sage-femme plausible (formation sans sage-femme déclarée mais avec accouchements)","ou":"Croiser avec les accouchements du RMA SMI","seuil":"Accouchements > 0 avec 0 sage-femme","si":"À vérifier"},"État fonctionnel renseigné":{"ce":"L'élément est décomposé par état (fonctionnel, hors service) : la somme des états = disponible","ou":"Maintenance > Éléments de données (catégories) ; contrôle à la saisie","seuil":"Somme des états = total","si":"Non fiable"},"Partenaires dépistés ≤ femmes positives":{"ce":"Partenaires dépistés cohérents avec les femmes enceintes positives","ou":"Comparaison au district","seuil":"Écart important à fixer","si":"À vérifier"}},"noms":{"LDU7i6hx3rq":"Nombre d'enfants mort-nés frais","Rllv6FgjjQS":"Nombre d'enfants mort-nés macérés","vibKxuLKDHM":"Nombre de naissances vivantes","lYTVXhlDfJe":"Nombre total de décès maternel audités","ZsSk8iBxTNA":"Femmes décédées en couche / avant admission","CuxjtgqZYFI":"Femmes décédées en couche / en institution","zgIJ7OqzZQ0":"Femmes décédées par complication pendant la grossesse / avant admission","WJSp9eiJsDE":"Femmes décédées par complication pendant la grossesse / en institution","jJGACeLMbGd":"Femmes décédées par complication post-partum après 24 h jusqu'à 42 jours / avant admission","KQo5nKMh4vs":"Femmes décédées par complication post-partum après 24 h jusqu'à 42 jours / en institution","bwmLtGYa9SK":"Femmes décédées par complication post-partum immédiat (24 h) / avant admission","Fr4FemhAYpd":"Femmes décédées par complication post-partum immédiat (24 h) / en institution","MEG37j6VL4z":"Accouchements autres dystociques (siège…)","h51x8VPzLAU":"Accouchements eutociques","SQRfN78X0pd":"Accouchements instrumentaux par ventouse","z7SxG1ZcwHh":"Accouchements normaux assistés par un personnel qualifié","Lm3EzUC0zMm":"Accouchements par césarienne","sWvc3f030Kn":"Population : naissances vivantes attendues","Otwf6t8LriB":"Femmes vues au premier contact (CPN1)","HHFGTxlf7kP":"Population : grossesses attendues","wKM1OEHJbtV":"Nouveau-nés décédés après 24 h jusqu'à 7 jours / avant admission","Z7JUg72gVk3":"Nouveau-nés décédés après 24 h jusqu'à 7 jours / en institution","K0Mf1f2y3pE":"Nouveau-nés décédés dans les 24 premières heures (hors réanimés sans succès) / avant admission","ztd948XeLCg":"Nouveau-nés décédés dans les 24 premières heures (hors réanimés sans succès) / en institution","TbeZQ38mTe9":"Nouveau-nés décédés entre le 8e et le 28e jour / avant admission","hlAp89h75ac":"Nouveau-nés décédés entre le 8e et le 28e jour / en institution","Fblkucw2Mq6":"Nouveau-nés réanimés sans succès","BHYf78Qiy2k":"Nombre total de décès maternel notifiés","YcBA4RoXef7":"Cas de dystocies pris en charge","J3bbj8G4zc1":"Cas de pré-éclampsie / éclampsie pris en charge","fVBxTu5Dbiz":"Cas d'hémorragies pris en charge (hors avortements)","iaCerr904uQ":"Cas d'infection puerpérale pris en charge (hors avortements)","aGD4DzW3k21":"Femmes reçues pour complications post-abortum","Xvj8e3Z08bA":"Nombre total de décès néonatals audités","Pqm3lN6ZzaA":"Enfants mort-nés de mères séropositives à la syphilis","IQj7HxUDcBf":"Enfants nés de mères séropositives à la syphilis","nxpVsaLbnfr":"Femmes ayant adopté une méthode de PF dans le post-partum immédiat","jAYzwdW328F":"Nombre total d'accouchées","aIBevVa75FD":"Nouveaux cas PF : pilule du lendemain","bxVOpIRfPp7":"Anciens cas PF utilisatrices de sayana press","Byi984dbjO0":"Anciens cas PF utilisatrices de Exluton/Microlut/Ovrette (COP)","c1R7RMwf50a":"Nouveaux cas PF : condom féminin","D05khEg6MTS":"Anciens cas PF utilisatrices de depo-provera","EUbpZHFzxIB":"Nouveaux cas PF : depo-provera","GiMcj6sbIof":"Nouveaux cas PF : DIU","gKf5ZQ6lTze":"Nouveaux cas PF : noristerat","hg0SJtijLC5":"Anciens cas PF utilisatrices de noristerat","K3AqRq9XCYR":"Anciens cas PF utilisatrices de implanon","lvhGpQpGiYA":"Nouveaux cas PF : implanon","NMmMnWo3Da9":"Nouveaux cas PF : jadelle","QWQPYK05Qbr":"Nouveaux cas PF : Exluton/Microlut/Ovrette (COP)","RkiWRRJmza3":"Anciens cas PF utilisatrices de jadelle","SJYYzbnm07D":"Nouveaux cas PF : vasectomie","tFqmdv8phsm":"Anciens cas PF utilisatrices de DIU","VNFBYtpCTV5":"Nouveaux cas PF : condom masculin","x1HtNFaUtfg":"Nouveaux cas PF : collier du cycle","X5H3Gl2g3hf":"Nouveaux cas PF : Zinnia/Microgynon/Confiance","y5gmeIoWYGw":"Anciens cas PF utilisatrices de Zinnia/Microgynon/Confiance","y9lmIRfYq4h":"Nouveaux cas PF : sayana press","alQKBXq2qZ2":"Vasectomie effectuée","bNQfbqxBn2S":"Condom masculin distribué","Br6ovdx7zp6":"CCV femme effectuée","ca259i38L7P":"Spermicide comprimé distribué","DSNcqHLRbYm":"Condom féminin distribué","fBepaTK5rpN":"Noristerat distribué","FXngj33WMsQ":"Zinnia/Microgynon/Confiance distribué","i6YSEx3GXBb":"Depo-provera distribué","kZBWZ8FD8HY":"Implanon distribué","MSEdVih93QV":"Pilule du lendemain distribuée","OVTOtDEFJGP":"Jadelle distribué","p5E0I8unzlb":"DIU distribué","pKeig5HToFg":"Spermicide crème distribué","QACZTqmeNkn":"Sayana press distribué","s9vg92RVGeU":"Collier du cycle distribué","v1HLb3cfx3M":"Exluton/Microlut/Ovrette distribué","abItoattF9a":"ASC : sayana press distribué aux anciens cas PF","DmRjXqDWaIL":"ASC : noristerat distribué aux nouveaux cas PF","DoAOZTWbbRm":"ASC : sayana press distribué aux nouveaux cas PF","DqtqJ0nIHOA":"ASC : pilule distribuée aux anciens cas PF","IBTETrqj33V":"ASC : depo-provera distribué aux nouveaux cas PF","NQBfS1RfLhz":"ASC : depo-provera distribué aux anciens cas PF","oK4H8Ln58mE":"ASC : condoms masculins distribués","u3U8nwEgLdJ":"ASC : noristerat distribué aux anciens cas PF","UXW2htwsZe7":"ASC : pilule distribuée aux nouveaux cas PF","vZG69JCgh3v":"ASC : condoms féminins distribués","b3VmsML6MLr":"Femmes vues au premier contact de la conception jusqu'à 12 SA","x0nuUMoP3YW":"Femmes enceintes séropositives à la syphilis ayant reçu un traitement adéquat","yp0MG3LK7Wk":"Femmes enceintes avec un résultat positif à la syphilis","qHcOJpFYXlI":"Femmes enceintes ayant eu plus de 4 contacts","SuAHtB8cwqk":"Femmes enceintes testées pour la syphilis (nouvellement dépistées)","QI6YOuTrKnr":"Femmes enceintes ayant pris plus de trois doses de TPI","sCfqObokCeB":"Femmes enceintes ayant pris trois doses de TPI","tUPcOweyw9Z":"Accouchements à domicile / en cours de trajet","cye6MgltaWk":"KC : anesthésie générale restante","S5ziJV4JGrd":"KC : rachianesthésie restante","pOR1FRjOCqw":"Femmes vues en consultation postnatale 2 (42e jour)","uQlwFZdVtZf":"Femmes vues en consultation postnatale 1 (8e jour)","bGFivBlBx1U":"Nombre d'avortements provoqués","jIfa0SItnuH":"Nombre d'avortements spontanés","Y94N7qluxnR":"Cas post-abortum ayant adopté une méthode de PF","nodoR8dofFd":"Nouvelles femmes enceintes souffrant de MAS","zZxKYztPSv6":"ASC : décès (C2) MAS sans complication","Pf7dwTHzxNf":"ASC : abandons (C3) MAS sans complication","TGLDjs75zsC":"ASC : guéris (C1) MAS sans complication","r8Tu76io8Kv":"ASC : non-répondants (C4) MAS sans complication","LRL072bgGvK":"ASC : nouvelles admissions MAS avec œdèmes (B3)","XfbZBSgC2f6":"ASC : nouvelles admissions MAS avec PB ou poids/taille (B1)","pKKMbySjWEf":"ASC : nouvelles admissions MAS avec rechute (B2)","UfejlkbTDnc":"ASC : réadmissions après abandon (B4)","UsYbGsGigVv":"ASC : anciens cas MAS avec complication","TPH8oPnKy0X":"ASC : nouveaux cas MAS avec complication","wZ5kc4iwPkg":"ASC : anciens cas MAS sans complication","jYoMk2Br9zX":"ASC : nouveaux cas MAS sans complication","q320pggTgOz":"Nombre de gynécologues-obstétriciens","RvkTsTb83ck":"Disponibilité en eau courante","tdVlBrdoUj8":"Disponibilité en électricité","IqVbo2AD1Kd":"Disponibilité en bâtiment de maternité","f4PYAlVHHRI":"Nombre de sages-femmes d'État","DhNMBdyxLkz":"Nombre de lits de maternité","JYnNnTqjNQJ":"Nombre total de décès néonatals notifiés","eu0nsTFGkAz":"Nombre d'ambulances","ruDxkZwmoGe":"Nombre d'aspirateurs de mucosités","YxgVTQXIRqB":"Nombre de systèmes CPAP pour bébé et nouveau-né","eZJFKqUw3Kp":"Nombre de postes d'oxygénothérapie mobiles","wGJCMzajcSi":"Nombre de lits d'hospitalisation en néonatologie","Oz28iu7c59a":"Nombre d'accoucheuses auxiliaires d'État","LCGPVTMaZiF":"Nombre de médecins généralistes","ggvRunNLWL5":"Nombre de pédiatres","DHOrcHnGxWZ":"Enfants ayant présenté les signes de la syphilis congénitale","hOMwTFKmYji":"Enfants avec signes de syphilis congénitale traités (libellé tronqué dans la lecture)","EVLP94fQyY6":"Partenaires de femmes enceintes ayant fait un test de dépistage","LySRMjCuU4v":"Partenaires positifs ayant reçu un traitement (libellé tronqué dans la lecture)","qwyLsmq2JZh":"Partenaires de femmes enceintes positifs à la syphilis","LxVtb7qWoTy":"Enfants nés de mères séropositives à la syphilis ayant bénéficié d'une prophylaxie (libellé tronqué)"}};

  /* ---------- utilitaires ---------- */
  const REF = /#\{([A-Za-z0-9]{11})(?:\.[A-Za-z0-9]{11})?(?:\.[A-Za-z0-9]{11})?\}/g;
  const refsOf = (s) => { const out = new Set(); String(s || '').replace(REF, (m, a) => { out.add(a); return m; }); return out; };
  const key = (set) => [...set].sort().join(',');
  const SWAP = { '<=': '>=', '>=': '<=', '<': '>', '>': '<', '==': '==', '!=': '!=' };
  const OPSYM = { '<=': '≤', '>=': '≥', '<': '<', '>': '>', '==': '=', '!=': '≠' };
  const CROSS_BY_ID = {};
  CROSS.forEach((r) => { r.refsG = refsOf(r.g); r.refsD = refsOf(r.d); r.refs = new Set([...r.refsG, ...r.refsD]); CROSS_BY_ID[r.id] = r; });
  const readable = (expr, nameOf) => String(expr).replace(REF, (m, a) => '« ' + (nameOf(a) || a) + ' »').replace(/\*/g, ' × ');

  // Une règle de validation DHIS2 couvre la règle du catalogue si ses deux membres portent exactement
  // les mêmes éléments (dans un sens ou dans l'autre) avec un opérateur compatible.
  function coverage(rule, vrs) {
    const out = { exact: [], proche: [] };
    vrs.forEach((v) => {
      const L = refsOf(v.leftSide && v.leftSide.expression), R = refsOf(v.rightSide && v.rightSide.expression);
      if (!L.size || !R.size) return;
      const op = DHA.dhisOp ? DHA.dhisOp(v.operator) : '==';
      const sameDir = key(L) === key(rule.refsG) && key(R) === key(rule.refsD);
      const revDir = key(L) === key(rule.refsD) && key(R) === key(rule.refsG);
      const opOk = (sameDir && (op === rule.op || (op === '<' && rule.op === '<='))) || (revDir && (SWAP[op] === rule.op || (op === '>' && rule.op === '<=')));
      if ((sameDir || revDir) && opOk) out.exact.push(v);
      else if (key(new Set([...L, ...R])) === key(rule.refs)) out.proche.push(v);
    });
    return out;
  }

  const VERDICT = { nonfiable: 'Non fiable', averifier: 'À vérifier', incomplet: 'Contrôles incomplets', aucun: 'Aucun constat', introuvable: 'Introuvable' };
  const VORDER = { introuvable: 0, nonfiable: 1, averifier: 2, incomplet: 3, aucun: 4 };

  /* ---------- analyse ---------- */
  // snap : instantané ; ids : liste d'identifiants ; findings : constats de DHA.analyze ; viol : résultats de valeurs (facultatif)
  DHA.fiab = {
    // éléments cités par les règles qui touchent la liste, mais absents de la liste
    refsAutres(snap, ids) {
      const set = new Set(ids), out = new Set();
      const ajoute = (rs) => { if ([...rs].some((i) => set.has(i))) rs.forEach((i) => { if (!set.has(i)) out.add(i); }); };
      CROSS.forEach((r) => ajoute(r.refs));
      ((snap && snap.data && snap.data.validationRules) || []).forEach((v) => { if (v.leftSide && v.rightSide) ajoute(new Set([...refsOf(v.leftSide.expression), ...refsOf(v.rightSide.expression)])); });
      return [...out];
    },
    CROSS, GENERIC, EXCEL, VERDICT, VORDER, readable, refsOf,
    run(snap, ids, findings, viol) {
      const D = (snap && snap.data) || {};
      const des = new Map((D.dataElements || []).map((d) => [d.id, d]));
      const nameOf = (i) => (des.get(i) && des.get(i).name) || (EXCEL.noms[i]) || null;
      const vrs = (D.validationRules || []).filter((v) => v.leftSide && v.rightSide);
      const byEl = new Map();
      (findings || []).forEach((f) => { if (f.type === 'élément de données') { if (!byEl.has(f.id)) byEl.set(f.id, []); byEl.get(f.id).push(f); } });
      const zeroEls = [];
      const covCache = {};
      CROSS.forEach((r) => { covCache[r.id] = coverage(r, vrs); });
      const rules = {}; // règles à créer, dédupliquées
      const rows = ids.map((id) => {
        const de = des.get(id);
        const row = { id, name: de ? de.name : (nameOf(id) || ''), found: !!de, constats: [], regles: [], dhisRegles: [], manuelles: [], donnees: [], actions: [] };
        if (!de) { row.verdict = 'introuvable'; row.actions.push({ t: 'config', txt: "Identifiant introuvable dans l'instance : vérifier le dictionnaire (identifiant erroné ou élément supprimé)." }); return row; }
        // 1. règles de l'audit (configuration)
        (byEl.get(id) || []).forEach((f) => { row.constats.push({ rule: f.rule, nom: f.ruleName, sev: f.sev, msg: f.msg }); row.actions.push({ t: 'config', txt: f.ruleName + ' : ' + f.msg, sev: f.sev }); });
        // 2. contrôles de configuration tirés de l'Excel
        const vt = de.valueType || '';
        const isCount = /^(INTEGER|NUMBER|INTEGER_POSITIVE|INTEGER_ZERO_OR_POSITIVE)$/.test(vt);
        const codes = EXCEL.elements[id] || [];
        if (isCount && codes.includes('G2') && de.zeroIsSignificant === false) {
          zeroEls.push(id);
        }
        if (codes.includes('M:Stock de fin de mois') && !/^LAST/.test(de.aggregationType || '')) {
          row.constats.push({ rule: 'F-STK', nom: 'Stock sommé sur la période', sev: 'haute', msg: 'Stock de fin de mois avec agrégation « ' + (de.aggregationType || '?') + ' » : sommé sur plusieurs mois.' });
          row.actions.push({ t: 'config', txt: 'Mettre l’agrégation sur « Dernière valeur » (stock de fin de mois).', sev: 'haute' });
        }
        // 3. règles croisées du catalogue qui touchent l'élément
        CROSS.forEach((r) => {
          const inExcel = codes.includes(r.id), inExpr = r.refs.has(id);
          if (!inExcel && !inExpr) return;
          const cov = covCache[r.id];
          const st = cov.exact.length ? 'couverte' : cov.proche.length ? 'proche' : 'absente';
          const entry = { id: r.id, nom: r.nom, gravite: r.gravite, couverture: st, couvertPar: (cov.exact.concat(cov.proche)).map((v) => v.name || v.id) };
          const vv = viol && viol[r.id];
          if (vv && !vv.erreur) entry.violations = { n: vv.n, compared: vv.compared, ouEx: vv.rows.slice(0, 5).map((x) => x.ouName + ' · ' + x.peName) };
          if (vv && vv.erreur) entry.erreur = vv.erreur;
          row.regles.push(entry);
          if (st === 'absente') {
            if (!rules[r.id]) rules[r.id] = { rule: r, elements: [] };
            rules[r.id].elements.push(id);
          }
          if (entry.violations && entry.violations.n > 0) row.donnees.push(entry);
        });
        // règles de validation de DHIS2 qui touchent l'élément (évaluées comme les autres)
        row.dhisRegles = [];
        vrs.forEach((v) => {
          if (refsOf(v.leftSide.expression).has(id) || refsOf(v.rightSide.expression).has(id)) {
            const vv = viol && viol['V:' + v.id];
            const entry = { id: 'V:' + v.id, nom: v.name || v.id, gravite: 'nonfiable', dhis: true };
            if (vv && !vv.erreur) entry.violations = { n: vv.n, compared: vv.compared, ouEx: vv.rows.slice(0, 5).map((x) => x.ouName + ' · ' + x.peName) };
            if (vv && vv.erreur) entry.erreur = vv.erreur;
            row.dhisRegles.push(entry);
            if (entry.violations && entry.violations.n > 0) row.donnees.push(entry);
          }
        });
        // 4. règles manuelles
        codes.filter((c) => c.startsWith('M:') && c !== 'M:Stock de fin de mois').forEach((c) => row.manuelles.push(c.slice(2)));
        // verdict
        const sevs = row.constats.map((c) => c.sev);
        const all = row.regles.concat(row.dhisRegles);
        const violNF = all.some((x) => x.violations && x.violations.n > 0 && x.gravite === 'nonfiable');
        const violAV = all.some((x) => x.violations && x.violations.n > 0 && x.gravite === 'averifier');
        if (sevs.includes('haute') || violNF) row.verdict = 'nonfiable';
        else if (sevs.includes('moyenne') || violAV) row.verdict = 'averifier';
        else if (all.length && !(viol && all.every((x) => x.violations))) row.verdict = 'incomplet';
        else row.verdict = 'aucun';
        return row;
      });
      rows.forEach((r) => {
        r.donnees.forEach((x) => r.actions.push({ t: 'donnees', txt: 'Vérifier la saisie dans les formations concernées : ' + x.nom + ' (' + x.violations.n + ' violation(s) sur ' + x.violations.compared + ').', ref: x.id }));
      });
      rows.sort((a, b) => VORDER[a.verdict] - VORDER[b.verdict] || String(a.name).localeCompare(String(b.name), 'fr'));
      const aCreer = Object.values(rules).map((x) => ({ id: x.rule.id, nom: x.rule.nom, gravite: x.rule.gravite, texte: readable(x.rule.g, nameOf) + ' ' + (OPSYM[x.rule.op] || x.rule.op) + ' ' + readable(x.rule.d, nameOf), gauche: x.rule.g, droite: x.rule.d, op: x.rule.op, note: x.rule.note || '', elements: x.elements }));
      const communs = [];
      if (zeroEls.length) communs.push({ id: 'C-ZERO', n: zeroEls.length, titre: 'Zéro significatif désactivé', texte: 'Les zéros saisis ne sont pas enregistrés : un zéro ne se distingue pas d\u2019un manquant dans les analyses.', action: 'Décider, élément par élément ou par groupe, d\u2019activer « zéro significatif » pour les effectifs où un zéro est une information.', ids: zeroEls });
      const aud = DHA.aud ? DHA.aud.identite(snap, ids) : new Map();
      return { rows, aCreer, communs, aud, n: ids.length, evalue: !!viol };
    },

    // Évalue, en lecture seule (GET analytics), les règles croisées qui touchent la liste.
    // Évalue aussi les règles de validation de DHIS2 qui touchent la liste (clés « V:<id> »).
    // opts : { mois: ['202301', ...], nUnites: nombre d'unités du niveau choisi } : les périodes sont découpées pour rester sous la limite de lignes d'analytics.
    async evalues(api, ids, periodes, ou, onProgress, snap, opts) {
      opts = opts || {};
      const idset = new Set(ids);
      const todo = CROSS.filter((r) => [...r.refs].some((i) => idset.has(i))).map((r) => ({ key: r.id, nom: r.nom, g: r.g, op: r.op, d: r.d, nrefs: r.refs.size }));
      ((snap && snap.data && snap.data.validationRules) || []).forEach((v) => {
        if (!(v.leftSide && v.rightSide)) return;
        const rs = new Set([...refsOf(v.leftSide.expression), ...refsOf(v.rightSide.expression)]);
        if ([...rs].some((i) => idset.has(i))) todo.push({ key: 'V:' + v.id, nom: v.name || v.id, g: v.leftSide.expression, op: DHA.dhisOp(v.operator), d: v.rightSide.expression, nrefs: rs.size });
      });
      const res = {};
      for (let k = 0; k < todo.length; k++) {
        const r = todo[k];
        if (onProgress) onProgress(k, todo.length, r.nom);
        try {
          const mois = opts.mois || DHA.expandPeriods([periodes]);
          const nU = Math.max(1, opts.nUnites || 50);
          const par = Math.max(1, Math.floor(40000 / (nU * Math.max(1, r.nrefs))));
          const parts = [];
          for (let i = 0; i < mois.length; i += par) parts.push(mois.slice(i, i + par));
          const agg = { n: 0, compared: 0, skipped: 0, capped: false, rows: [], byPe: {} };
          for (const pe of parts) {
            const x = await DHA.evalValueRule(api, { gauche: r.g, op: r.op, droite: r.d, periodes: pe.join(' '), ou }, { cap: opts.cap || 200000 });
            agg.n += x.n; agg.compared += x.compared; agg.skipped += x.skipped; agg.capped = agg.capped || x.capped;
            Object.keys(x.byPe || {}).forEach((k) => { agg.byPe[k] = (agg.byPe[k] || 0) + x.byPe[k]; });
            agg.rows = agg.rows.concat(x.rows);
          }
          res[r.key] = agg;
        } catch (e) { res[r.key] = { erreur: String(e && e.message || e) }; }
      }
      return res;
    },

    toCsv(result) {
      const A = DHA.aud;
      const res = result.res || result;
      const fi = (r) => A.fiche(r, res, result.audit);
      const cols = [{ label: 'Élément', key: 'name' }, { label: 'Identifiant', key: 'id' }];
      A.VOLETS.forEach(([v, l]) => {
        cols.push({ label: l + ' : statut', get: (r) => A.STATUT[fi(r)[v].statut] });
        cols.push({ label: l + ' : détail', get: (r) => fi(r)[v].constats.concat((fi(r)[v].manuelles || []).map((m) => 'Manuel : ' + m)).join(' | ') });
      });
      cols.push({ label: 'Action proposée', get: (r) => r.actions.filter((a) => a.t !== 'donnees').map((a) => a.txt).join(' | ') });
      return DHA.toCsv(result.rows, cols);
    },

    toHtml(result, ctx) {
      const A = DHA.aud;
      const e = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const col = { ok: '#1a7f37', attention: '#bf8700', alerte: '#cf222e', introuvable: '#8250df', nm: '#8c959f' };
      const rows = result.rows, audit = result.audit || null;
      const fiches = new Map(rows.map((r) => [r.id, A.fiche(r, result, audit)]));
      const badge = (k) => `<span class="b" style="background:${col[k]}">${e(A.STATUT[k])}</span>`;
      const nAl = (r) => A.VOLETS.filter(([v]) => fiches.get(r.id)[v].statut === 'alerte').length;
      const nAt = (r) => A.VOLETS.filter(([v]) => fiches.get(r.id)[v].statut === 'attention').length;
      const prio = rows.filter((r) => nAl(r) + nAt(r) > 0 || fiches.get(r.id).v1.statut === 'introuvable').sort((a, b) => nAl(b) - nAl(a) || nAt(b) - nAt(a) || String(a.name).localeCompare(String(b.name), 'fr'));
      const tally = (v) => ['alerte', 'attention', 'ok', 'nm', 'introuvable'].map((k) => rows.filter((r) => fiches.get(r.id)[v].statut === k).length);
      const data = rows.filter((r) => r.donnees.length);
      const mg = {};
      rows.forEach((r) => r.manuelles.forEach((m) => { (mg[m] = mg[m] || { nom: m, ce: (EXCEL.manuelles[m] || {}).ce || '', els: [] }).els.push(r.name); }));
      const manuGroups = Object.values(mg).sort((a, b) => b.els.length - a.els.length);
      const comp = audit ? [...audit.completude.entries()] : [];
      return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Audit des éléments de données</title><style>
body{font:14px/1.45 system-ui,Segoe UI,Arial;margin:24px;color:#1f2328;max-width:1300px}h1{font-size:22px}h2{font-size:17px;margin-top:28px;border-bottom:1px solid #d0d7de;padding-bottom:4px}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #d0d7de;padding:5px 8px;vertical-align:top;text-align:left;font-size:13px}th{background:#f6f8fa}td.n,th.n{text-align:right}
.b{display:inline-block;border-radius:10px;padding:1px 9px;font-size:12px;font-weight:600;color:#fff}.m{color:#57606a;font-size:12px}.mono{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#57606a}ul{margin:2px 0;padding-left:18px}.box{border:1px solid #d0d7de;border-radius:6px;padding:8px 12px;margin:10px 0}.warn{border-color:#bf8700;background:#fff8c5}</style></head><body>
<h1>Audit des éléments de données</h1>
<p class="m">Instance : ${e(ctx && ctx.instance || '')} · Instantané : ${e(ctx && ctx.date || '')} · ${result.n} élément(s)${audit ? ' · Période auditée : ' + e(audit.cfg.debut) + ' à ' + e(audit.cfg.fin) : ''}</p>
${audit ? '' : '<div class="box warn"><b>Audit sur les données non lancé.</b> Seul le volet 1 (identité et doublons) est mesuré.</div>'}
${audit && audit.erreurs.length ? `<div class="box warn"><b>Parties non lues :</b><ul>${audit.erreurs.map((x) => `<li>${e(x)}</li>`).join('')}</ul></div>` : ''}
<table><tr><th>Volet</th><th class="n">Alerte</th><th class="n">Attention</th><th class="n">OK</th><th class="n">Non mesuré</th><th class="n">Introuvable</th></tr>
${A.VOLETS.map(([v, l]) => `<tr><td>${e(l)}</td>${tally(v).map((n) => `<td class="n">${n}</td>`).join('')}</tr>`).join('')}</table>
${(result.communs || []).map((c) => `<div class="box"><b>${e(c.titre)} : ${c.n} élément(s).</b> ${e(c.texte)}<br><span class="m">Action proposée : ${e(c.action)}</span></div>`).join('')}
<h2>1. Éléments à traiter en priorité (${prio.length})</h2>
<table><tr><th>Élément</th>${A.VOLETS.map(([, l]) => `<th>${e(l)}</th>`).join('')}</tr>
${prio.map((r) => { const f = fiches.get(r.id); return `<tr><td>${e(r.name || '(introuvable)')}<div class="mono">${e(r.id)}</div></td>${A.VOLETS.map(([v]) => `<td>${badge(f[v].statut)}<ul>${f[v].constats.map((c) => `<li>${e(c)}</li>`).join('')}</ul></td>`).join('')}</tr>`; }).join('') || `<tr><td colspan="6">Aucun élément en alerte ou en attention.</td></tr>`}</table>
<h2>2. Complétude par centre</h2>
${comp.length ? comp.map(([ds, c]) => c.nm ? `<div class="box"><b>${e(ds)}</b> : non mesuré${c.erreur ? ' (' + e(c.erreur) + ')' : ''}</div>` : `<div class="box"><b>${e(c.nom)}</b> ${badge(c.statut)}<br>${Math.round((c.taux || 0) * 100)} % des rapports attendus reçus (${e(c.fenetre)}), ${c.attendues} formation(s) attendues.
<details><summary>${c.silencieuses.length} formation(s) sans aucun rapport</summary><ul>${c.silencieuses.map((o) => `<li>${e(o.name)} <span class="m">${e(o.district)}</span></li>`).join('')}</ul></details>
<details><summary>${c.irregulieres.length} formation(s) irrégulières (moins de la moitié des mois)</summary><ul>${c.irregulieres.map((o) => `<li>${e(o.name)} <span class="m">${e(o.district)} · ${o.n} mois sur ${c.mois}</span></li>`).join('')}</ul></details></div>`).join('') : '<p class="m">Non mesuré.</p>'}
<h2>3. Valeurs qui violent les règles</h2>
${result.evalue ? `<p class="m">Période ${e(ctx && ctx.evalue && ctx.evalue.periodes || '')} · unités d'organisation ${e(ctx && ctx.evalue && ctx.evalue.ou || '')}</p>` : '<p class="m">Non évalué.</p>'}
<table><tr><th>Élément</th><th>Règle violée</th><th>Violations</th><th>Exemples (unité · période)</th></tr>
${data.map((r) => r.donnees.map((x) => `<tr><td>${e(r.name)}</td><td>${e(x.nom)}${x.dhis === true ? ' <span class="m">(règle DHIS2)</span>' : ''}</td><td>${x.violations.n} / ${x.violations.compared}</td><td class="m">${e(x.violations.ouEx.join(' ; '))}</td></tr>`).join('')).join('') || '<tr><td colspan="4">Aucune violation relevée.</td></tr>'}</table>
<h2>4. Vérifications manuelles (par règle)</h2>
${manuGroups.map((g) => `<details style="margin:4px 0"><summary><b>${e(g.nom)}</b> : ${g.els.length} élément(s)</summary><div class="m" style="margin:4px 0 8px 16px">${e(g.ce)}</div><ul>${g.els.map((x) => `<li>${e(x)}</li>`).join('')}</ul></details>`).join('') || '<p class="m">Aucune.</p>'}
<h2>5. Règles proposées pour DHIS2 (${result.aCreer.length})</h2>
<p class="m">Règles du dictionnaire que DHIS2 ne contient pas encore. Elles sont déjà contrôlées par l'extension ; les ajouter dans DHIS2 permettrait un contrôle à la saisie.</p>
<table><tr><th>Règle</th><th>Expression</th><th>Gravité</th><th>Éléments de la liste concernés</th></tr>
${result.aCreer.map((x) => `<tr><td>${e(x.nom)}<div class="mono">${e(x.id)}</div>${x.note ? `<div class="m">${e(x.note)}</div>` : ''}</td><td>${e(x.texte)}<div class="mono">${e(x.gauche)} ${e(x.op)} ${e(x.droite)}</div></td><td>${x.gravite === 'nonfiable' ? 'Impossible' : 'À vérifier'}</td><td class="m">${e(x.elements.length)}</td></tr>`).join('') || '<tr><td colspan="4">Aucune règle manquante.</td></tr>'}</table>
</body></html>`;
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DHA;
})(typeof globalThis !== 'undefined' ? globalThis : this);

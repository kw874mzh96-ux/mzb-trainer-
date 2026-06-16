/**
 * TK Titles Configuration
 * All Themenkatalog titles from the original MZB Trainer
 */

const TK_TITLES = {
  1: "Aufbau der Nucleotide. Primär- und Sekundärstruktur der Nucleinsäuren",
  2: "Kondensierung der DNA in eukaryotischen Zellen. Die Rolle der Topoisomerasen und der Chromatinproteine",
  3: "Aufbau des menschlichen Genoms; codierende und genregulatorische Sequenzen",
  4: "Die nicht-codierenden Regionen des menschlichen Genoms: repetitive Sequenzen, Transposons; Entstehung und Rolle der Pseudogene",
  5: "Semikonservative DNA-Replikation. Replikationsgabel, Leit- und Folgestrang",
  6: "Der Replikationsvorgang bei Pro- und Eukaryonten. Vergleich der daran beteiligten Proteine und Enzyme",
  7: "Die Telomer-Region; die Funktion der Telomerase und die biologische und medizinische Bedeutung ihrer An- bzw. Abwesenheit in Zellen",
  8: "Die wichtigsten DNA-Schäden und -Reparaturmechanismen. Folge und Reparaturmechanismus der Desaminierung",
  9: "Entstehung und Reparatur der Thymindimere. Entstehung und Reparatur von Fehlpaarungen ('mismatch') in der DNA",
  10: "Mechanismus der Entstehung spontaner Punktmutationen; Die möglichen Auswirkungen einer Punktmutation bzw. eines Einzelnukleotidpolymorphismus auf die Struktur des betroffenen Proteins",
  11: "Struktur und Funktion der RNA-Polymerase in E. coli. Initiation und Termination der Transkription bei Prokaryonten; die prokaryontische Transkriptionseinheit",
  12: "Regelung der Transkription bei Prokaryonten",
  13: "Die eukaryotische Transkriptionseinheit. Initiation und Termination der Transkription in eukaryotischen Zellen",
  14: "Regelung der Transkription bei Eukaryonten",
  15: "Prozessierung der mRNA bei Eukaryonten",
  16: "Rolle von genetischen Variationen in der Pathogenese humaner Krankheiten. Nachweis der genetischen (Risiko)faktoren",
  17: "Prinzip und Anwendungsgebiete der Polymerase-Kettenreaktion (PCR) sowie der real-time PCR",
  18: "Begriff und Analyse von genetischen Polymorphismen und Mutationen (DNA-Sequenzierung und gezielte Methoden)",
  19: "Herstellung rekombinanter DNA (Klonierung) und ihre wichtigsten Anwendungsgebiete (Reporter- und Expressionsvektoren)",
  20: "Alternative Reifung der mRNA und nachträgliche Modifizierung ihres codierenden Bereichs. Die Bedeutung dieser Mechanismen in der Regelung der Genexpression",
  21: "Synthese und Funktion von mikro-RNA in eukaryotischen Zellen",
  22: "Rolle der DNA-Methylierung und Histonmodifikationen",
  23: "Der genetische Code. Codon–Anticodon-Bindung. Die Rolle und Funktionsweise der Aminoacyl-tRNA-Synthetasen",
  24: "Struktur und Funktion der Ribosomen. Der Ribosomzyklus. Die Rolle der tRNA während der Translation",
  25: "Initiation der Translation bei Prokaryoten und Eukaryoten",
  26: "Regelung der Translation bei Eukaryoten. Rolle der Phosphorylierung des Faktors eIF2",
  27: "Ablauf der Elongation der Translation in prokaryotischen und eukaryotischen Zellen. Die Termination. Hemmstoffe der Proteinsynthese",
  28: "Proteinfaltung und Chaperonproteine",
  29: "Posttranslationale Modifikationen in dem endoplasmatischen Retikulum",
  30: "Struktur und posttranslationale Modifikationen von Kollagen. Für Membranbindung verantwortliche posttranslationale Modifikationen. Proteinphosphorylierung",
  31: "Analyse der Genexpression in vitro mittels real-time PCR und DNA-Microarrays",
  32: "Der Begriff der Proteostase. Intrazelluläre Abbauwege von Proteinen",
  33: "Funktion und Aufbau der Elemente des Ubiquitin–Proteasom-Systems. Das Immunproteasom",
  34: "Typen der Autophagozytose; Rolle der Lysosomen",
  35: "Replikation der Bakteriophagen: lytischer und lysogener Vermehrungszyklus",
  36: "Klassifizierung tierischer Viren nach ihren Replikationsmechanismen. Struktur und Replikation der Retroviren",
  37: "Grundverfahren in der humanen Gentherapie (in vivo und ex vivo Methoden; Genaugmentation; virale und nicht-virale Vektoren; gezieltes Genome Editing mit Hilfe der CRISPR/Cas9-Methode)",
  38: "Biomedizinische Anwendung gentechnischer Verfahren (transgene Tiere; Knock-out-, Knock-in- und Knock-down-Techniken; Klonen)",
  39: "Kernrezeptoren; die Steroid-Thyroid-Retinoid-Rezeptor-Superfamilie; der Ah-Rezeptor",
  40: "Klassifizierung und Wirkmechanismen der membranständigen Rezeptoren",
  41: "Typen und Wirkweise der an der Signalweiterleitung beteiligten GTP-bindenden Proteinen",
  42: "Aktivierungsmechanismen der wichtigsten Serin/Threonin-Proteinkinasen",
  43: "Der cAMP-Signalweg; Regelung der Genexpression durch cAMP",
  44: "Signalübertragung durch Phosphatidyl-Inositol-Derivate",
  45: "Der NFκB- und TGFβ-Signalwege",
  46: "Struktur und Wirkweise von Rezeptor-Tyrosinkinasen. Die Erk1/2 MAP-Kinase-Kaskade",
  47: "Signalwege des Insulinrezeptors",
  48: "Signalübertragung von Zytokinrezeptoren",
  49: "Die mTOR und AMPK als Signalintegratoren in der koordinierten Regelung des Stoffwechsels, der Translation sowie der Autophagie",
  50: "Zelluläre Sauerstoff-Sensormechanismen und ihre Adaptation bei Sauerstoffmangel",
  51: "Regelung des Zellzyklus in den G1- und S-Phasen; Übergang in die S-Phase",
  52: "Regelung des Zellzyklus in den G2- und M-Phasen",
  53: "Erkennung von DNA-Schäden und Kontrolle der Fertigstellung der DNA-Replikation während des Zellzyklus",
  54: "Molekularer Hintergrund der Tumorentstehung",
  55: "Struktur und Funktion vom Apoptosom, DISC und PIDDosom",
  56: "Typen und Funktionen von Bcl-2-Proteinen in verschiedenen apoptotischen Signalwegen. Das 'Überlebenssignal'",
  57: "Aktivierung und Funktionsweise der apoptotischen Caspasen; die Rolle des Granzyms B",
  58: "Typen des nicht-apoptotischen programmierten Zelltodes",
  59: "Regelung der Expression und der Aktivität von p53; die Rolle des p53 in der Bestimmung des Zellschicksals",
  60: "Molekulare Mechanismen in den Alterungsprozessen",
  61: "Aufbau eukaryontischer Zellen. Die Bedeutung der Kompartimentierung; Eigenschaften der Zellorganellen",
  62: "Aufbau des Zytoskeletts; Struktur und Funktion der Motorproteine",
  63: "Der sekretorische Weg und die Bedeutung der Rab-Proteine in der Regelung des vesikulären Transports",
  64: "Endo- und Exozytose",
  65: "Entstehung des Proteoms der Organellen. Mechanismen der Proteinsortierung",
  66: "Proteinsortierung im Laufe des sekretorischen Weges",
  67: "Nucleocytoplasmatischer Transport",
  68: "Transmembranärer Proteintransport",
  69: "ER- und mitochondriale Stresskonzepte; die ungefaltete Proteinantwort (UPR) und ER-induzierte Apoptose",
  70: "N-Glykosylierung der Proteine und ihre Rolle in der Qualitätskontrolle. ERAD",
  71: "Eigenschaften des Metaboloms der Organellen. Besonderheiten und Aufrechterhaltung des inneren Milieus von Organellen",
  72: "Rolle der extrazellulären Matrix in der Signalübertragung (am Beispiel des Integrinrezeptors) sowie in der Metastasierung von Tumoren",
  73: "Zellbiologische Untersuchungsmethoden: Zellkultivierung, Zellfraktionierung, in vivo Mikroskopie, Durchflusszytometrie, FACS"
};

// Chapter configuration
const CHAPTERS = {
  I: 'I. DNA und RNA',
  II: 'II. Posttranskription & Translation',
  III: 'III. Signalübertragung & Zellzyklus',
  IV: 'IV. Zellbiologie'
};

// TK to Chapter mapping
const TK_TO_CHAPTER = {
  1: 'I', 2: 'I', 3: 'I', 4: 'I', 5: 'I', 6: 'I', 7: 'I', 8: 'I', 9: 'I', 10: 'I', 11: 'I', 12: 'I', 13: 'I', 14: 'I', 15: 'I', 16: 'I', 17: 'I', 18: 'I', 19: 'I',
  20: 'II', 21: 'II', 22: 'II', 23: 'II', 24: 'II', 25: 'II', 26: 'II', 27: 'II', 28: 'II', 29: 'II', 30: 'II', 31: 'II', 32: 'II', 33: 'II', 34: 'II', 35: 'II', 36: 'II', 37: 'II', 38: 'II',
  39: 'III', 40: 'III', 41: 'III', 42: 'III', 43: 'III', 44: 'III', 45: 'III', 46: 'III', 47: 'III', 48: 'III', 49: 'III', 50: 'III', 51: 'III', 52: 'III', 53: 'III', 54: 'III', 55: 'III', 56: 'III', 57: 'III', 58: 'III', 59: 'III', 60: 'III',
  61: 'IV', 62: 'IV', 63: 'IV', 64: 'IV', 65: 'IV', 66: 'IV', 67: 'IV', 68: 'IV', 69: 'IV', 70: 'IV', 71: 'IV', 72: 'IV', 73: 'IV'
};

// Chapter to TKs mapping
const CHAPTER_TO_TKS = {
  I: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  II: [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38],
  III: [39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60],
  IV: [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73]
};

module.exports = {
  TK_TITLES,
  CHAPTERS,
  TK_TO_CHAPTER,
  CHAPTER_TO_TKS
};

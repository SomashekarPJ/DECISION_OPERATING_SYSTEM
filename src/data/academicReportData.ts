// Academic Project Report Data for DecisionOS v2
// Structured exactly following the 69-page VTU / Ghousia College of Engineering B.E. Project Report skeleton.

export interface AcademicPage {
  pageNumber: number; // 1 to 69
  displayPageNumber?: string; // e.g. "I", "II", "1", "2", ...
  headerTitle: string;
  year: string;
  chapterTitle?: string;
  chapterNumber?: number;
  sectionTitle?: string;
  contentHtml?: string;
  figureComponent?: string; // Key to identify which diagram to render
  type: 'cover' | 'certificate' | 'acknowledgement' | 'abstract' | 'declaration' | 'toc' | 'figures' | 'chapter';
}

export const REPORT_METADATA = {
  projectTitle: 'DECISIONOS V2: MULTI-AGENT AUTONOMOUS DECISION AI AND DETERMINISTIC BUSINESS ANALYTICS PLATFORM',
  shortTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
  degree: 'BACHELOR OF ENGINEERING',
  department: 'DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING',
  branch: 'COMPUTER SCIENCE & ENGINEERING',
  courseCode: 'BCS786',
  academicYear: '2025 - 2026',
  subYear: '2024-25',
  university: 'VISVESVARAYA TECHNOLOGICAL UNIVERSITY',
  universityAddress: 'Jnana Sangama, Belagavi – 590014',
  college: 'GHOUSIA COLLEGE OF ENGINEERING',
  collegeAddress: 'RAMANAGARA - 562159',
  collegeAffiliation: '(Accredited by NBA, affiliated to VTU, Belagavi, Approved by AICTE, New Delhi)',
  studentName: 'HEMASHREE D B',
  studentUSN: '1GC22CS034',
  guideName: 'Ms. SJ Shaheena Begum',
  guideDesignation: 'Assistant Professor & Dept. of CSE',
  coordinatorName: 'Dr Omar Khan Durrani',
  coordinatorDesignation: 'Associate Professor & HOD, Dept of ISE',
  hodName: 'Dr Dilshad Begum',
  hodDesignation: 'Professor & HOD, Dept of CSE',
  principalName: 'Dr NS Kumar',
  principalDesignation: 'Principal, GCE, Ramanagara',
  footerDept: 'Dept. of CSE, GCE RAMANAGARA',
};

export const REPORT_PAGES: AcademicPage[] = [
  // Page 1: Cover Page
  {
    pageNumber: 1,
    headerTitle: '',
    year: '2025 - 2026',
    type: 'cover',
  },
  // Page 2: Certificate
  {
    pageNumber: 2,
    headerTitle: '',
    year: '2025 - 2026',
    type: 'certificate',
  },
  // Page 3: Acknowledgement
  {
    pageNumber: 3,
    displayPageNumber: 'Ⅰ',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    type: 'acknowledgement',
  },
  // Page 4: Abstract
  {
    pageNumber: 4,
    displayPageNumber: 'Ⅱ',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    type: 'abstract',
  },
  // Page 5: Declaration
  {
    pageNumber: 5,
    headerTitle: '',
    year: '2025 - 2026',
    type: 'declaration',
  },
  // Page 6: Table of Contents - Part 1
  {
    pageNumber: 6,
    displayPageNumber: 'Ⅲ',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    type: 'toc',
  },
  // Page 7: Table of Contents - Part 2
  {
    pageNumber: 7,
    displayPageNumber: 'Ⅳ',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    type: 'toc',
  },
  // Page 8: List of Figures
  {
    pageNumber: 8,
    displayPageNumber: 'Ⅴ',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    type: 'figures',
  },

  // ==========================================
  // CHAPTER 1: INTRODUCTION (Pages 9 to 15 / Numbered 1 to 7)
  // ==========================================
  // Page 9 (Page 1)
  {
    pageNumber: 9,
    displayPageNumber: '1',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 1,
    chapterTitle: 'INTRODUCTION',
    sectionTitle: '1.1 OVERVIEW',
    figureComponent: 'Fig1_1_SystemOverview',
    type: 'chapter',
  },
  // Page 10 (Page 2)
  {
    pageNumber: 10,
    displayPageNumber: '2',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 1,
    chapterTitle: 'INTRODUCTION',
    sectionTitle: '1.2 PROBLEM STATEMENT',
    type: 'chapter',
  },
  // Page 11 (Page 3)
  {
    pageNumber: 11,
    displayPageNumber: '3',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 1,
    chapterTitle: 'INTRODUCTION',
    sectionTitle: '1.3 THE SOLUTION & 1.4 OBJECTIVES',
    type: 'chapter',
  },
  // Page 12 (Page 4)
  {
    pageNumber: 12,
    displayPageNumber: '4',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 1,
    chapterTitle: 'INTRODUCTION',
    sectionTitle: '1.5 PROJECT SCOPE & 1.6 EXISTING SYSTEM',
    type: 'chapter',
  },
  // Page 13 (Page 5)
  {
    pageNumber: 13,
    displayPageNumber: '5',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 1,
    chapterTitle: 'INTRODUCTION',
    sectionTitle: '1.7 PROPOSED SYSTEM & 1.7.1 DATA PROCESSING',
    type: 'chapter',
  },
  // Page 14 (Page 6)
  {
    pageNumber: 14,
    displayPageNumber: '6',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 1,
    chapterTitle: 'INTRODUCTION',
    sectionTitle: '1.7.2 SECURITY AND AUDIT & 1.8 ORGANIZATION',
    type: 'chapter',
  },
  // Page 15 (Page 7)
  {
    pageNumber: 15,
    displayPageNumber: '7',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 1,
    chapterTitle: 'INTRODUCTION',
    sectionTitle: '1.8 ORGANIZATION OF PROJECT REPORT (CONTD)',
    type: 'chapter',
  },

  // ==========================================
  // CHAPTER 2: LITERATURE SURVEY (Pages 16 to 25 / Numbered 8 to 17)
  // ==========================================
  // Page 16 (Page 8)
  {
    pageNumber: 16,
    displayPageNumber: '8',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: 'THEORETICAL FOUNDATIONS AND BENCHMARKS',
    type: 'chapter',
  },
  // Page 17 (Page 9)
  {
    pageNumber: 17,
    displayPageNumber: '9',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1 SURVEY PAPERS - 2.1.1 MULTI-AGENT SYSTEMS',
    type: 'chapter',
  },
  // Page 18 (Page 10)
  {
    pageNumber: 18,
    displayPageNumber: '10',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.2 DETERMINISTIC MCDA & TOPSIS MATRIX',
    type: 'chapter',
  },
  // Page 19 (Page 11)
  {
    pageNumber: 19,
    displayPageNumber: '11',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.3 PREDICTIVE RETENTION & CHURN ML',
    type: 'chapter',
  },
  // Page 20 (Page 12)
  {
    pageNumber: 20,
    displayPageNumber: '12',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.4 HIGH-FREQUENCY SALES FORECASTING',
    type: 'chapter',
  },
  // Page 21 (Page 13)
  {
    pageNumber: 21,
    displayPageNumber: '13',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.5 EXPLAINABLE AI (XAI) & SHAP REASONING',
    type: 'chapter',
  },
  // Page 22 (Page 14)
  {
    pageNumber: 22,
    displayPageNumber: '14',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.6 ROBUST OPTIMIZATION & MONTE CARLO',
    type: 'chapter',
  },
  // Page 23 (Page 15)
  {
    pageNumber: 23,
    displayPageNumber: '15',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.7 NL INTERFACES & 2.1.8 PROVENANCE',
    type: 'chapter',
  },
  // Page 24 (Page 16)
  {
    pageNumber: 24,
    displayPageNumber: '16',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.9 COGNITIVE DSS & 2.1.10 VISUAL ANALYTICS',
    type: 'chapter',
  },
  // Page 25 (Page 17)
  {
    pageNumber: 25,
    displayPageNumber: '17',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 2,
    chapterTitle: 'LITERATURE SURVEY',
    sectionTitle: '2.1.10 (CONTD) & RESEARCH GAPS IDENTIFIED',
    type: 'chapter',
  },

  // ==========================================
  // CHAPTER 3: SOFTWARE REQUIREMENTS SPECIFICATIONS (Pages 26 to 30 / Numbered 18 to 22)
  // ==========================================
  // Page 26 (Page 18)
  {
    pageNumber: 26,
    displayPageNumber: '18',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 3,
    chapterTitle: 'SOFTWARE REQUIREMENT SPECIFICATIONS',
    sectionTitle: '3.1 FUNCTIONAL REQUIREMENTS (1 TO 15)',
    type: 'chapter',
  },
  // Page 27 (Page 19)
  {
    pageNumber: 27,
    displayPageNumber: '19',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 3,
    chapterTitle: 'SOFTWARE REQUIREMENT SPECIFICATIONS',
    sectionTitle: '3.2 NON-FUNCTIONAL REQUIREMENTS',
    type: 'chapter',
  },
  // Page 28 (Page 20)
  {
    pageNumber: 28,
    displayPageNumber: '20',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 3,
    chapterTitle: 'SOFTWARE REQUIREMENT SPECIFICATIONS',
    sectionTitle: '3.2 NON-FUNCTIONAL REQUIREMENTS (CONTD)',
    type: 'chapter',
  },
  // Page 29 (Page 21)
  {
    pageNumber: 29,
    displayPageNumber: '21',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 3,
    chapterTitle: 'SOFTWARE REQUIREMENT SPECIFICATIONS',
    sectionTitle: '3.3 SYSTEM REQUIREMENTS (HARDWARE & SOFTWARE)',
    type: 'chapter',
  },
  // Page 30 (Page 22)
  {
    pageNumber: 30,
    displayPageNumber: '22',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 3,
    chapterTitle: 'SOFTWARE REQUIREMENT SPECIFICATIONS',
    sectionTitle: 'TECHNICAL JUSTIFICATION OF SOFTWARE STACK',
    type: 'chapter',
  },

  // ==========================================
  // CHAPTER 4: SYSTEM ANALYSIS AND DESIGN (Pages 31 to 49 / Numbered 23 to 41)
  // ==========================================
  // Page 31 (Page 23)
  {
    pageNumber: 31,
    displayPageNumber: '23',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.1 HIGH LEVEL DESIGN & ARCHITECTURE',
    type: 'chapter',
  },
  // Page 32 (Page 24)
  {
    pageNumber: 32,
    displayPageNumber: '24',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.1.1 ARCHITECTURAL MODULES (3 TO 7)',
    type: 'chapter',
  },
  // Page 33 (Page 25)
  {
    pageNumber: 33,
    displayPageNumber: '25',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '8. CLOUD INFRASTRUCTURE & SUMMARY TABLE',
    type: 'chapter',
  },
  // Page 34 (Page 26)
  {
    pageNumber: 34,
    displayPageNumber: '26',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.2 SYSTEM ARCHITECTURE DIAGRAM & DATAFLOW',
    figureComponent: 'Fig4_1_SystemArchitecture',
    type: 'chapter',
  },
  // Page 35 (Page 27)
  {
    pageNumber: 35,
    displayPageNumber: '27',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.2.1 DB DESIGN & SCHEMA SPECIFICATIONS',
    figureComponent: 'Fig4_2_DatabaseDesign',
    type: 'chapter',
  },
  // Page 36 (Page 28)
  {
    pageNumber: 36,
    displayPageNumber: '28',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.2.2 DATABASE DESIGN SCHEMA DICTIONARY',
    type: 'chapter',
  },
  // Page 37 (Page 29)
  {
    pageNumber: 37,
    displayPageNumber: '29',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.3 LOW LEVEL DESIGN - 4.3.1 USE CASE DIAGRAM',
    figureComponent: 'Fig4_3_UseCaseDiagram',
    type: 'chapter',
  },
  // Page 38 (Page 30)
  {
    pageNumber: 38,
    displayPageNumber: '30',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'USE CASES SPECIFICATION & ACTOR RELATIONSHIPS',
    type: 'chapter',
  },
  // Page 39 (Page 31)
  {
    pageNumber: 39,
    displayPageNumber: '31',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.3.2 SEQUENCE DIAGRAM & MESSAGE FLOW',
    type: 'chapter',
  },
  // Page 40 (Page 32)
  {
    pageNumber: 40,
    displayPageNumber: '32',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'SEQUENCE DIAGRAM & FLOW OF INTERACTIONS',
    figureComponent: 'Fig4_4_SequenceDiagram',
    type: 'chapter',
  },
  // Page 41 (Page 33)
  {
    pageNumber: 41,
    displayPageNumber: '33',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.3.3 ACTIVITY DIAGRAM',
    figureComponent: 'Fig4_5_ActivityDiagram',
    type: 'chapter',
  },
  // Page 42 (Page 34)
  {
    pageNumber: 42,
    displayPageNumber: '34',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'ACTIVITY INTERPRETATION & 4.3.4 CLASS DIAGRAM',
    type: 'chapter',
  },
  // Page 43 (Page 35)
  {
    pageNumber: 43,
    displayPageNumber: '35',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'CLASS DIAGRAM MODULES (ENGINE & PIPELINE)',
    type: 'chapter',
  },
  // Page 44 (Page 36)
  {
    pageNumber: 44,
    displayPageNumber: '36',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'CLASS RELATIONSHIPS & ARCHITECTURAL COUPLING',
    type: 'chapter',
  },
  // Page 45 (Page 37)
  {
    pageNumber: 45,
    displayPageNumber: '37',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'UML CLASS DIAGRAM VISUALIZATION',
    figureComponent: 'Fig4_6_ClassDiagram',
    type: 'chapter',
  },
  // Page 46 (Page 38)
  {
    pageNumber: 46,
    displayPageNumber: '38',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'CLASS ATTRIBUTES & OPERATIONS CATALOG',
    type: 'chapter',
  },
  // Page 47 (Page 39)
  {
    pageNumber: 47,
    displayPageNumber: '39',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: '4.4 USER INTERFACE DESIGN & EXECUTIVE PRINCIPLES',
    type: 'chapter',
  },
  // Page 48 (Page 40)
  {
    pageNumber: 48,
    displayPageNumber: '40',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'COMMAND CENTRE & DECISION COCKPIT PANELS',
    type: 'chapter',
  },
  // Page 49 (Page 41)
  {
    pageNumber: 49,
    displayPageNumber: '41',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 4,
    chapterTitle: 'SYSTEM ANALYSIS AND DESIGN',
    sectionTitle: 'USER JOURNEY FLOW & UI TECHNOLOGY STACK',
    type: 'chapter',
  },

  // ==========================================
  // CHAPTER 5: IMPLEMENTATION (Pages 50 to 54 / Numbered 42 to 46)
  // ==========================================
  // Page 50 (Page 42)
  {
    pageNumber: 50,
    displayPageNumber: '42',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 5,
    chapterTitle: 'IMPLEMENTATION',
    sectionTitle: '5.1 MODULES & 5.2.1 STATISTICAL PROFILING',
    type: 'chapter',
  },
  // Page 51 (Page 43)
  {
    pageNumber: 51,
    displayPageNumber: '43',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 5,
    chapterTitle: 'IMPLEMENTATION',
    sectionTitle: '5.2.2 4-AGENT ORCHESTRATION & PSEUDO-CODE',
    type: 'chapter',
  },
  // Page 52 (Page 44)
  {
    pageNumber: 52,
    displayPageNumber: '44',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 5,
    chapterTitle: 'IMPLEMENTATION',
    sectionTitle: '5.2.3 DETERMINISTIC TOPSIS & SERVER GATEWAY',
    type: 'chapter',
  },
  // Page 53 (Page 45)
  {
    pageNumber: 53,
    displayPageNumber: '45',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 5,
    chapterTitle: 'IMPLEMENTATION',
    sectionTitle: '5.3 ALGORITHMS USED: SHANNON ENTROPY & TOPSIS',
    type: 'chapter',
  },
  // Page 54 (Page 46)
  {
    pageNumber: 54,
    displayPageNumber: '46',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 5,
    chapterTitle: 'IMPLEMENTATION',
    sectionTitle: '5.3.3 EVALUATION METRICS & 5.3.4 SYSTEM SUMMARY',
    type: 'chapter',
  },

  // ==========================================
  // CHAPTER 6: TESTING (Pages 55 to 58 / Numbered 47 to 50)
  // ==========================================
  // Page 55 (Page 47)
  {
    pageNumber: 55,
    displayPageNumber: '47',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 6,
    chapterTitle: 'TESTING',
    sectionTitle: '6.1 TYPES OF TESTS (UNIT, INTEGRATION, FUNCTIONAL)',
    type: 'chapter',
  },
  // Page 56 (Page 48)
  {
    pageNumber: 56,
    displayPageNumber: '48',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 6,
    chapterTitle: 'TESTING',
    sectionTitle: '6.1.4 SYSTEM, WHITE BOX & BLACK BOX TESTING',
    type: 'chapter',
  },
  // Page 57 (Page 49)
  {
    pageNumber: 57,
    displayPageNumber: '49',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 6,
    chapterTitle: 'TESTING',
    sectionTitle: '6.2 TEST CASE DESIGN - TABLE 6.1 MATHEMATICAL DDM',
    type: 'chapter',
  },
  // Page 58 (Page 50)
  {
    pageNumber: 58,
    displayPageNumber: '50',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 6,
    chapterTitle: 'TESTING',
    sectionTitle: 'TABLES 6.2, 6.3 & 6.4 (UI, ERRORS & PERFORMANCE)',
    type: 'chapter',
  },

  // ==========================================
  // CHAPTER 7: RESULTS AND SNAPSHOTS (Pages 59 to 65 / Numbered 51 to 57)
  // ==========================================
  // Page 59 (Page 51)
  {
    pageNumber: 59,
    displayPageNumber: '51',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 7,
    chapterTitle: 'RESULTS AND SNAPSHOTS',
    sectionTitle: 'EXPERIMENTAL SETUP & SERVER CONTROLLER',
    type: 'chapter',
  },
  // Page 60 (Page 52)
  {
    pageNumber: 60,
    displayPageNumber: '52',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 7,
    chapterTitle: 'RESULTS AND SNAPSHOTS',
    sectionTitle: '7.1 EXPERIMENTAL BENCHMARKS & MODEL METRICS',
    type: 'chapter',
  },
  // Page 61 (Page 53)
  {
    pageNumber: 61,
    displayPageNumber: '53',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 7,
    chapterTitle: 'RESULTS AND SNAPSHOTS',
    sectionTitle: 'CODE DEMONSTRATION & MATHEMATICAL PIPELINE',
    type: 'chapter',
  },
  // Page 62 (Page 54)
  {
    pageNumber: 62,
    displayPageNumber: '54',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 7,
    chapterTitle: 'RESULTS AND SNAPSHOTS',
    sectionTitle: '7.2 OUTPUT RESULTS & REAL-WORLD BUSINESS MISSIONS',
    type: 'chapter',
  },
  // Page 63 (Page 55)
  {
    pageNumber: 63,
    displayPageNumber: '55',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 7,
    chapterTitle: 'RESULTS AND SNAPSHOTS',
    sectionTitle: '7.3 INTERFACE SNAPSHOTS - FIG 7.1 & FIG 7.2',
    figureComponent: 'Fig7_1_CommandCentreSnapshot',
    type: 'chapter',
  },
  // Page 64 (Page 56)
  {
    pageNumber: 64,
    displayPageNumber: '56',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 7,
    chapterTitle: 'RESULTS AND SNAPSHOTS',
    sectionTitle: 'FIG 7.3 & 7.4 ANALYTICAL DISCUSSION',
    figureComponent: 'Fig7_3_MCDAMatrixSnapshot',
    type: 'chapter',
  },
  // Page 65 (Page 57)
  {
    pageNumber: 65,
    displayPageNumber: '57',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterNumber: 7,
    chapterTitle: 'RESULTS AND SNAPSHOTS',
    sectionTitle: 'EXECUTIVE FINDINGS & MEASURABLE ROI',
    type: 'chapter',
  },

  // ==========================================
  // CONCLUSION, FEATURE ENHANCEMENT & REFERENCES (Pages 66 to 69 / Numbered 58 to 61)
  // ==========================================
  // Page 66 (Page 58)
  {
    pageNumber: 66,
    displayPageNumber: '58',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterTitle: 'CONCLUSION',
    type: 'chapter',
  },
  // Page 67 (Page 59)
  {
    pageNumber: 67,
    displayPageNumber: '59',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterTitle: 'FEATURE ENHANCEMENT',
    sectionTitle: 'ADVANCED MODELING, MULTI-MODAL & AUTONOMOUS ACTION',
    type: 'chapter',
  },
  // Page 68 (Page 60)
  {
    pageNumber: 68,
    displayPageNumber: '60',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterTitle: 'FEATURE ENHANCEMENT (CONTD)',
    sectionTitle: 'MULTILINGUAL, REAL-TIME STREAMING & 3D ANALYTICS',
    type: 'chapter',
  },
  // Page 69 (Page 61)
  {
    pageNumber: 69,
    displayPageNumber: '61',
    headerTitle: 'DECISIONOS V2: AUTONOMOUS DECISION AI PLATFORM',
    year: '2025 - 2026',
    chapterTitle: 'REFERENCES',
    type: 'chapter',
  },
];

export interface ChapterSectionInfo {
  chapter: string;
  title: string;
  pageStart: number;
  pageEnd: number;
}

export const CHAPTER_SECTIONS: ChapterSectionInfo[] = [
  { chapter: 'Preliminary', title: 'Cover Page', pageStart: 1, pageEnd: 1 },
  { chapter: 'Preliminary', title: 'Certificate of Authenticity', pageStart: 2, pageEnd: 2 },
  { chapter: 'Preliminary', title: 'Acknowledgement', pageStart: 3, pageEnd: 3 },
  { chapter: 'Preliminary', title: 'Abstract', pageStart: 4, pageEnd: 4 },
  { chapter: 'Preliminary', title: 'Declaration', pageStart: 5, pageEnd: 5 },
  { chapter: 'Preliminary', title: 'Table of Contents', pageStart: 6, pageEnd: 7 },
  { chapter: 'Preliminary', title: 'List of Figures & Tables', pageStart: 8, pageEnd: 8 },
  { chapter: 'Chapter 1', title: 'Introduction', pageStart: 9, pageEnd: 15 },
  { chapter: 'Chapter 2', title: 'Literature Survey', pageStart: 16, pageEnd: 25 },
  { chapter: 'Chapter 3', title: 'System Requirement Specification', pageStart: 26, pageEnd: 30 },
  { chapter: 'Chapter 4', title: 'System Analysis and Design', pageStart: 31, pageEnd: 49 },
  { chapter: 'Chapter 5', title: 'Implementation', pageStart: 50, pageEnd: 54 },
  { chapter: 'Chapter 6', title: 'Testing', pageStart: 55, pageEnd: 58 },
  { chapter: 'Chapter 7', title: 'Results and Snapshots', pageStart: 59, pageEnd: 65 },
  { chapter: 'Chapter 8', title: 'Conclusion', pageStart: 66, pageEnd: 66 },
  { chapter: 'Chapter 9', title: 'Feature Enhancement', pageStart: 67, pageEnd: 68 },
  { chapter: 'References', title: 'References & Citations', pageStart: 69, pageEnd: 69 },
];

import type { ClassLevel, CmsContent, CurriculumResource, Subject } from './types';

export const CLASS_LEVELS: ClassLevel[] = [
  {
    id: 'KG1',
    code: 'KG1',
    name: 'Kindergarten 1 (KG1)',
    section: 'Kindergarten',
    displayOrder: 1,
    termTuitionNgn: 65000,
    ageRange: '3–4 years',
    description: 'Foundational early years literacy, numeracy readiness, rhymes, motor development, and social habits aligned with NERDC Early Childhood Care Education (ECCE).',
  },
  {
    id: 'KG2',
    code: 'KG2',
    name: 'Kindergarten 2 (KG2)',
    section: 'Kindergarten',
    displayOrder: 2,
    termTuitionNgn: 65000,
    ageRange: '4–5 years',
    description: 'Phonics progression, number recognition and counting, environmental awareness, guided drawing, and interactive storytelling.',
  },
  {
    id: 'KG3',
    code: 'KG3',
    name: 'Kindergarten 3 (KG3)',
    section: 'Kindergarten',
    displayOrder: 3,
    termTuitionNgn: 70000,
    ageRange: '5–6 years',
    description: 'Primary readiness year covering simple sentence reading, addition and subtraction within 20, basic science exploration, and civic habits.',
  },
  {
    id: 'PRI1',
    code: 'Primary 1',
    name: 'Primary 1',
    section: 'Primary',
    displayOrder: 4,
    termTuitionNgn: 85000,
    ageRange: '6–7 years',
    description: 'Lower Basic Education Year 1 following the NERDC 9-Year Basic Education Curriculum.',
  },
  {
    id: 'PRI2',
    code: 'Primary 2',
    name: 'Primary 2',
    section: 'Primary',
    displayOrder: 5,
    termTuitionNgn: 85000,
    ageRange: '7–8 years',
    description: 'Lower Basic Education Year 2 building fluent reading comprehension, place value arithmetic, and structured nature study.',
  },
  {
    id: 'PRI3',
    code: 'Primary 3',
    name: 'Primary 3',
    section: 'Primary',
    displayOrder: 6,
    termTuitionNgn: 90000,
    ageRange: '8–9 years',
    description: 'Lower Basic completion year strengthening multiplication, structured writing, civic responsibility, and basic ICT literacy.',
  },
  {
    id: 'PRI4',
    code: 'Primary 4',
    name: 'Primary 4',
    section: 'Primary',
    displayOrder: 7,
    termTuitionNgn: 95000,
    ageRange: '9–10 years',
    description: 'Middle Basic Education Year 1 introducing fractions, structured science inquiry, Nigerian history, and pre-vocational skills.',
  },
  {
    id: 'PRI5',
    code: 'Primary 5',
    name: 'Primary 5',
    section: 'Primary',
    displayOrder: 8,
    termTuitionNgn: 95000,
    ageRange: '10–11 years',
    description: 'Middle Basic Education Year 2 emphasizing quantitative reasoning, verbal aptitude, environmental science, and digital skills.',
  },
  {
    id: 'PRI6',
    code: 'Primary 6',
    name: 'Primary 6',
    section: 'Primary',
    displayOrder: 9,
    termTuitionNgn: 105000,
    ageRange: '11–12 years',
    description: 'Primary completion and National Common Entrance preparation with full mock assessments and analytical problem solving.',
  },
  {
    id: 'JSS1',
    code: 'JSS1',
    name: 'Junior Secondary 1 (JSS1)',
    section: 'Junior Secondary',
    displayOrder: 10,
    termTuitionNgn: 125000,
    ageRange: '12–13 years',
    description: 'Upper Basic Year 1 introducing Basic Science & Technology, Business Studies, National Values, and structured secondary study habits.',
  },
  {
    id: 'JSS2',
    code: 'JSS2',
    name: 'Junior Secondary 2 (JSS2)',
    section: 'Junior Secondary',
    displayOrder: 11,
    termTuitionNgn: 125000,
    ageRange: '13–14 years',
    description: 'Upper Basic Year 2 advancing algebraic equations, laboratory concepts, bookkeeping fundamentals, and civic governance.',
  },
  {
    id: 'JSS3',
    code: 'JSS3',
    name: 'Junior Secondary 3 (JSS3)',
    section: 'Junior Secondary',
    displayOrder: 12,
    termTuitionNgn: 135000,
    ageRange: '14–15 years',
    description: 'BECE (Junior WAEC) preparation year with structured revision syllabi, past-paper practice, and Senior Secondary pathway advising.',
  },
  {
    id: 'SSS1',
    code: 'SSS1',
    name: 'Senior Secondary 1 (SSS1)',
    section: 'Senior Secondary',
    displayOrder: 13,
    termTuitionNgn: 155000,
    ageRange: '15–16 years',
    description: 'NERDC Senior Secondary Education Curriculum Year 1 covering compulsory cross-cutting subjects plus Science, Humanities, and Business streams.',
  },
  {
    id: 'SSS2',
    code: 'SSS2',
    name: 'Senior Secondary 2 (SSS2)',
    section: 'Senior Secondary',
    displayOrder: 14,
    termTuitionNgn: 155000,
    ageRange: '16–17 years',
    description: 'Deepening mastery across core and elective WAEC/NECO subjects with intensive practical demonstrations and analytical essays.',
  },
  {
    id: 'SSS3',
    code: 'SSS3',
    name: 'Senior Secondary 3 (SSS3)',
    section: 'Senior Secondary',
    displayOrder: 15,
    termTuitionNgn: 170000,
    ageRange: '17–18 years',
    description: 'Final Senior Secondary examination readiness for WAEC SSCE, NECO SSCE, and UTME university entrance examinations.',
  },
];

interface SubjectTemplate {
  code: string;
  title: string;
  category: Subject['category'];
  nerdcSource: string;
  overview: string;
  objectives: string[];
  topics: [string, string, string];
  reading: string[];
}

const KG_SUBJECTS: SubjectTemplate[] = [
  {
    code: 'LIT',
    title: 'Early Literacy & Phonics',
    category: 'Early Years',
    nerdcSource: 'NERDC Early Childhood Care Education (ECCE) Curriculum',
    overview: 'Letter-sound recognition, oral storytelling, tracing strokes, picture vocabulary, and listening comprehension.',
    objectives: ['Recognize uppercase and lowercase letter sounds', 'Blend simple two- and three-letter CVC words', 'Retell short illustrated stories in sequence'],
    topics: ['Letter Sounds A–M & Tracing', 'Letter Sounds N–Z & Blending', 'Simple Sight Words & Story Comprehension'],
    reading: ['NERDC ECCE Literacy Activity Guide', 'SNCL Phonics Workbook Series'],
  },
  {
    code: 'NUM',
    title: 'Early Numeracy & Shapes',
    category: 'Early Years',
    nerdcSource: 'NERDC Early Childhood Care Education (ECCE) Curriculum',
    overview: 'Counting objects, number formation, sorting by size and colour, basic 2D shapes, and simple concrete addition.',
    objectives: ['Count and write whole numbers accurately', 'Identify circles, squares, triangles, and rectangles', 'Compare quantities using more, less, and equal'],
    topics: ['Counting & Number Formation', 'Sorting, Patterns & Basic Shapes', 'Simple Concrete Addition & Subtraction'],
    reading: ['NERDC ECCE Numeracy Framework', 'SNCL Early Number Cards'],
  },
  {
    code: 'ENV',
    title: 'Basic Science & Environment',
    category: 'Early Years',
    nerdcSource: 'NERDC ECCE Environmental Studies Guide',
    overview: 'Parts of the body, personal hygiene, living and non-living things, weather observation, and safe habits at home.',
    objectives: ['Identify parts of the human body and hygiene practices', 'Distinguish living plants and animals from objects', 'Observe daily weather patterns safely'],
    topics: ['My Body & Personal Hygiene', 'Plants, Animals & Home Safety', 'Weather, Water & Clean Surroundings'],
    reading: ['NERDC Early Science Discovery Guide'],
  },
  {
    code: 'SOC',
    title: 'Social Habits & Creative Arts',
    category: 'Early Years',
    nerdcSource: 'NERDC ECCE Social & Aesthetic Development',
    overview: 'Polite greetings, family roles, Nigerian cultural rhymes, colouring, paper craft, and cooperative virtual circle time.',
    objectives: ['Practice courteous greetings and classroom manners', 'Recognize family and community helpers', 'Express ideas through drawing and rhythm'],
    topics: ['My Family & Good Manners', 'Community Helpers & Nigerian Rhymes', 'Guided Drawing, Colours & Paper Craft'],
    reading: ['NERDC Creative & Social Habits Manual'],
  },
];

const PRIMARY_SUBJECTS: SubjectTemplate[] = [
  {
    code: 'ENG',
    title: 'English Studies',
    category: 'Core',
    nerdcSource: 'NERDC 9-Year Basic Education Curriculum (Primary)',
    overview: 'Structured phonics, grammar, reading comprehension, creative composition, listening, and spoken English fluency.',
    objectives: ['Read age-appropriate passages fluently with comprehension', 'Apply parts of speech and punctuation in clear paragraphs', 'Write guided letters, stories, and descriptive compositions'],
    topics: ['Comprehension, Nouns & Sentence Construction', 'Verbs, Tenses & Guided Composition', 'Vocabulary Development, Reading Fluency & Revision'],
    reading: ['NERDC Primary English Curriculum', 'SNCL Structured Grammar & Comprehension Notes'],
  },
  {
    code: 'MTH',
    title: 'Mathematics',
    category: 'Core',
    nerdcSource: 'NERDC 9-Year Basic Education Curriculum (Primary)',
    overview: 'Whole numbers, place value, arithmetic operations, fractions, measurement, geometry, and everyday word problems.',
    objectives: ['Perform accurate multi-digit arithmetic operations', 'Solve practical fraction, time, and Nigerian Naira problems', 'Measure length, weight, perimeter, and identify plane shapes'],
    topics: ['Whole Numbers, Place Value & Basic Operations', 'Fractions, Decimals & Money Calculations', 'Measurement, Geometry & Everyday Statistics'],
    reading: ['NERDC Primary Mathematics Curriculum', 'SNCL Worked Examples & Drill Book'],
  },
  {
    code: 'BST',
    title: 'Basic Science & Technology (BST)',
    category: 'STEM',
    nerdcSource: 'NERDC 9-Year Basic Education Curriculum (Primary BST)',
    overview: 'Integrated Basic Science, Basic Technology, Physical & Health Education, and Information Technology fundamentals.',
    objectives: ['Observe and record simple scientific investigations', 'Explain safe use of everyday tools and computer hardware', 'Apply personal health, nutrition, and safety principles'],
    topics: ['Living Things, Matter & Energy Basics', 'Simple Machines, Safety & Personal Health', 'Computer Parts, Digital Literacy & Environmental Care'],
    reading: ['NERDC Primary BST Curriculum', 'SNCL Illustrated Science Activity Notes'],
  },
  {
    code: 'NVE',
    title: 'National Values Education (Civic & Social Studies)',
    category: 'Humanities',
    nerdcSource: 'NERDC 9-Year Basic Education Curriculum (Primary NVE)',
    overview: 'Civic duties, Nigerian national symbols, community leadership, security awareness, and peaceful coexistence.',
    objectives: ['Identify Nigerian national symbols and civic responsibilities', 'Explain the roles of family, school, and local governance', 'Practice personal security awareness online and offline'],
    topics: ['Family, Culture & National Symbols', 'Civic Duties, Rights & Leadership', 'Personal Safety, Honesty & Community Cooperation'],
    reading: ['NERDC Primary National Values Curriculum'],
  },
  {
    code: 'PVS',
    title: 'Pre-Vocational Studies (Agriculture & Home Economics)',
    category: 'Pre-Vocational',
    nerdcSource: 'NERDC 9-Year Basic Education Curriculum (Primary PVS)',
    overview: 'Crop production basics, soil types, balanced meals, clothing care, and responsible home management.',
    objectives: ['Describe common Nigerian food crops and soil care', 'Identify food groups for healthy child growth', 'Demonstrate basic home organization and hygiene habits'],
    topics: ['Introduction to Agriculture & Useful Plants', 'Healthy Nutrition & Home Care', 'Simple Gardening & Practical Life Skills'],
    reading: ['NERDC Primary Pre-Vocational Studies Guide'],
  },
  {
    code: 'HIS',
    title: 'Nigerian History & Heritage',
    category: 'Humanities',
    nerdcSource: 'NERDC Re-introduced Primary History Curriculum',
    overview: 'Peoples of Nigeria, historic kingdoms, states and capitals, heroes and heroines, and national heritage.',
    objectives: ['Locate major Nigerian regions, states, and historic kingdoms', 'Describe contributions of notable Nigerian leaders', 'Understand historical continuity in local communities'],
    topics: ['Origin of Communities & Nigerian Regions', 'Historic Kingdoms & Traditional Institutions', 'Nigerian Heroes, Independence & National Unity'],
    reading: ['NERDC Primary History Curriculum Guide'],
  },
];

const JSS_SUBJECTS: SubjectTemplate[] = [
  {
    code: 'ENG',
    title: 'English Studies',
    category: 'Core',
    nerdcSource: 'NERDC Upper Basic (JSS1–JSS3) Curriculum',
    overview: 'Oral English phonetics, grammatical structures, summary writing, formal letters, and Nigerian/African prose & poetry.',
    objectives: ['Analyze comprehension passages and write concise summaries', 'Produce formal letters, argumentative essays, and narratives', 'Identify literary devices in prescribed Junior Secondary texts'],
    topics: ['Speech Sounds, Clauses & Narrative Essays', 'Formal Writing, Direct/Indirect Speech & Prose', 'Summary Skills, Poetry Appreciation & BECE Revision'],
    reading: ['NERDC Upper Basic English Curriculum', 'SNCL JSS English Anthology & Grammar Notes'],
  },
  {
    code: 'MTH',
    title: 'Mathematics',
    category: 'Core',
    nerdcSource: 'NERDC Upper Basic (JSS1–JSS3) Curriculum',
    overview: 'Number bases, algebraic expressions, linear equations, plane geometry, mensuration, and introductory probability/statistics.',
    objectives: ['Simplify algebraic expressions and solve linear equations', 'Calculate angles, areas, and volumes of standard geometric solids', 'Interpret statistical tables, bar charts, and mean/median/mode'],
    topics: ['Number Systems, Indices & Algebraic Simplification', 'Linear Equations, Inequalities & Coordinate Graphs', 'Geometry, Mensuration & Introductory Statistics'],
    reading: ['NERDC Upper Basic Mathematics Curriculum', 'SNCL Step-by-Step Worked Solutions'],
  },
  {
    code: 'BST',
    title: 'Basic Science & Technology',
    category: 'STEM',
    nerdcSource: 'NERDC Upper Basic (JSS1–JSS3) BST Curriculum',
    overview: 'Integrated Physics, Chemistry, Biology, Technical Drawing, Workshop Safety, and Computer Studies / Programming basics.',
    objectives: ['Explain atomic structure, chemical mixtures, and living systems', 'Construct orthographic projections and describe energy conversion', 'Write structured algorithms and use productivity software safely'],
    topics: ['Living Cells, Matter & Chemical Changes', 'Force, Energy, Technical Drawing & Materials', 'Digital Citizenship, Spreadsheets & Coding Foundations'],
    reading: ['NERDC Upper Basic BST Curriculum', 'SNCL Virtual Science Lab Manual'],
  },
  {
    code: 'BUS',
    title: 'Business Studies',
    category: 'Business',
    nerdcSource: 'NERDC Upper Basic (JSS1–JSS3) Curriculum',
    overview: 'Office practice, commerce, double-entry bookkeeping, consumer rights, keyboarding, and entrepreneurship principles.',
    objectives: ['Prepare simple cash books, journals, and trial balances', 'Explain channels of trade, banking, and consumer protection', 'Apply ethical business and digital keyboarding skills'],
    topics: ['Introduction to Commerce & Office Organization', 'Double-Entry Bookkeeping & Cash Books', 'Consumer Protection, Entrepreneurship & Trial Balance'],
    reading: ['NERDC Upper Basic Business Studies Curriculum'],
  },
  {
    code: 'NVE',
    title: 'National Values Education',
    category: 'Humanities',
    nerdcSource: 'NERDC Upper Basic (JSS1–JSS3) NVE Curriculum',
    overview: 'Nigerian constitution, rule of law, democratic institutions, human rights, social cohesion, and personal security.',
    objectives: ['Explain the structure of Nigerian federalism and rule of law', 'Identify fundamental human rights and civic obligations', 'Evaluate solutions to contemporary social challenges'],
    topics: ['Constitutional Democracy & Rule of Law', 'Human Rights, Duties & National Institutions', 'Peacebuilding, Security & Ethical Citizenship'],
    reading: ['NERDC Upper Basic National Values Guide'],
  },
  {
    code: 'PVS',
    title: 'Pre-Vocational Studies (Agric & Home Economics)',
    category: 'Pre-Vocational',
    nerdcSource: 'NERDC Upper Basic (JSS1–JSS3) PVS Curriculum',
    overview: 'Agricultural science systems, animal husbandry, family resource management, nutrition, and textile craftsmanship.',
    objectives: ['Classify Nigerian agricultural systems and farm implements', 'Plan nutritious family budgets and food preservation methods', 'Apply sustainable agricultural and home economics practices'],
    topics: ['Crop & Livestock Production Principles', 'Soil Management, Nutrition & Resource Planning', 'Agribusiness Basics & Practical Project Work'],
    reading: ['NERDC Upper Basic PVS Guide'],
  },
];

const SSS_SUBJECTS: SubjectTemplate[] = [
  {
    code: 'ENG',
    title: 'English Language',
    category: 'Core',
    nerdcSource: 'NERDC Senior Secondary Education Curriculum (Cross-Cutting)',
    overview: 'Compulsory Senior Secondary English covering WAEC/NECO essay writing, comprehension, summary, lexis & structure, and oral test of English.',
    objectives: ['Compose clear expository, argumentative, and formal speech essays', 'Extract concise summary points without lifting verbatim', 'Master oral stress, vowel/consonant contrasts, and register'],
    topics: ['Advanced Lexis, Structure & Argumentative Writing', 'Comprehension Inference, Clauses & Summary Mastery', 'Oral English Phonology & SSCE Examination Strategy'],
    reading: ['NERDC Senior Secondary English Curriculum', 'SNCL SSCE Writing & Summary Compendium'],
  },
  {
    code: 'MTH',
    title: 'General Mathematics',
    category: 'Core',
    nerdcSource: 'NERDC Senior Secondary Education Curriculum (Cross-Cutting)',
    overview: 'Compulsory Senior Secondary Mathematics: logarithms, quadratic equations, trigonometry, circle theorems, calculus basics, and probability.',
    objectives: ['Solve quadratic, simultaneous, and trigonometric equations', 'Prove circle geometry theorems and solve bearing problems', 'Analyze grouped statistical distributions and probability trees'],
    topics: ['Indices, Logarithms, Surds & Quadratic Equations', 'Trigonometry, Circle Geometry & Mensuration', 'Vectors, Introductory Calculus & Statistical Analysis'],
    reading: ['NERDC Senior Secondary Mathematics Curriculum', 'SNCL SSCE Mathematics Problem Bank'],
  },
  {
    code: 'CIV',
    title: 'Civic Education',
    category: 'Core',
    nerdcSource: 'NERDC Senior Secondary Education Curriculum (Cross-Cutting)',
    overview: 'Compulsory Senior Secondary Civic Education examining citizenship, democracy, civil society, public service, and global human rights.',
    objectives: ['Evaluate democratic governance and constitutional safeguards', 'Analyze causes and prevention of civic apathy and corruption', 'Demonstrate informed responsible citizenship'],
    topics: ['Citizenship, Constitution & Representative Democracy', 'Human Rights, Rule of Law & Civil Society', 'Public Service Integrity & Youth Leadership'],
    reading: ['NERDC Senior Secondary Civic Education Curriculum'],
  },
  {
    code: 'PHY',
    title: 'Physics',
    category: 'STEM',
    nerdcSource: 'NERDC Senior Secondary Science & Mathematics Curriculum',
    overview: 'Mechanics, waves, optics, electricity, magnetism, thermodynamics, and modern atomic physics with virtual practical analysis.',
    objectives: ['Apply Newton’s laws, work-energy principles, and gas laws', 'Analyze electric circuits, electromagnetic induction, and optics', 'Interpret experimental graphs, slopes, and error bounds'],
    topics: ['Kinematics, Dynamics & Conservation of Energy', 'Thermal Physics, Waves & Geometrical Optics', 'Electricity, Magnetism & Modern Atomic Physics'],
    reading: ['NERDC Senior Secondary Physics Curriculum', 'SNCL Virtual Practical Physics Guide'],
  },
  {
    code: 'CHM',
    title: 'Chemistry',
    category: 'STEM',
    nerdcSource: 'NERDC Senior Secondary Science & Mathematics Curriculum',
    overview: 'Stoichiometry, chemical bonding, periodicity, electrochemistry, chemical equilibrium, and organic chemistry.',
    objectives: ['Balance redox and stoichiometric chemical equations accurately', 'Predict trends across the periodic table and bond structures', 'Classify organic functional groups and industrial processes'],
    topics: ['Atomic Theory, Bonding & Stoichiometry', 'Acids, Bases, Salts, Energetics & Equilibrium', 'Electrochemistry & Organic Chemistry Pathways'],
    reading: ['NERDC Senior Secondary Chemistry Curriculum', 'SNCL Qualitative & Volumetric Analysis Notes'],
  },
  {
    code: 'BIO',
    title: 'Biology',
    category: 'STEM',
    nerdcSource: 'NERDC Senior Secondary Science & Mathematics Curriculum',
    overview: 'Cell biology, plant and mammalian physiology, ecology, genetics, adaptation, and public health biology.',
    objectives: ['Explain cellular transport, photosynthesis, and respiration', 'Analyze mammalian organ systems and homeostatic regulation', 'Solve Mendelian genetics problems and ecological relationships'],
    topics: ['Cell Organization, Nutrition & Transport Systems', 'Excretion, Coordination & Reproductive Biology', 'Ecology, Genetics, Variation & Evolution'],
    reading: ['NERDC Senior Secondary Biology Curriculum', 'SNCL Illustrated Biology Study Manual'],
  },
  {
    code: 'ECO',
    title: 'Economics',
    category: 'Business',
    nerdcSource: 'NERDC Senior Secondary Business & Humanities Curriculum',
    overview: 'Microeconomic demand and supply, market structures, national income accounting, monetary policy, and Nigerian economic development.',
    objectives: ['Interpret demand, supply, and elasticity diagrams quantitatively', 'Compare market structures and production cost curves', 'Evaluate fiscal policy, inflation, and international trade'],
    topics: ['Basic Economic Concepts, Demand & Supply Analysis', 'Production Theory, Market Structures & Financial Systems', 'National Income, Public Finance & International Trade'],
    reading: ['NERDC Senior Secondary Economics Curriculum'],
  },
  {
    code: 'DPR',
    title: 'Data Processing (Trade / Entrepreneurship)',
    category: 'STEM',
    nerdcSource: 'NERDC Senior Secondary Trade / Entrepreneurship Curriculum',
    overview: 'Compulsory trade subject covering relational databases, spreadsheets, networking, web design, information security, and IT ethics.',
    objectives: ['Design normalized relational database tables and queries', 'Build dynamic spreadsheet models and structured web pages', 'Apply data protection, backup, and cybersecurity practices'],
    topics: ['Data Representation, Operating Systems & Spreadsheets', 'Relational Database Design & Structured Queries', 'Networking, Web Fundamentals & Information Security'],
    reading: ['NERDC Senior Secondary Data Processing Curriculum'],
  },
];

function templatesForSection(section: ClassLevel['section']): SubjectTemplate[] {
  if (section === 'Kindergarten') return KG_SUBJECTS;
  if (section === 'Primary') return PRIMARY_SUBJECTS;
  if (section === 'Junior Secondary') return JSS_SUBJECTS;
  return SSS_SUBJECTS;
}

export function buildSeedSubjectsAndResources(): {
  subjects: Subject[];
  resources: CurriculumResource[];
} {
  const subjects: Subject[] = [];
  const resources: CurriculumResource[] = [];

  for (const level of CLASS_LEVELS) {
    const templates = templatesForSection(level.section);
    for (const tpl of templates) {
      const subjectId = `${level.id}-${tpl.code}`;
      const isMathOrSci = tpl.code === 'MTH' || tpl.code === 'PHY' || tpl.code === 'BST' || tpl.code === 'NUM';
      subjects.push({
        id: subjectId,
        classLevelId: level.id,
        code: `${level.code.replace(/\s+/g, '')}-${tpl.code}`,
        title: tpl.title,
        category: tpl.category,
        nerdcSource: tpl.nerdcSource,
        curriculumVersion: 'NERDC 2024/2026 Aligned v1.0',
        overview: `${level.name} ${tpl.title}: ${tpl.overview}`,
        learningObjectives: tpl.objectives,
        schemeOfWork: [
          { term: 'First Term', week: 1, topic: tpl.topics[0], subtopics: ['Core definitions and foundational concepts', 'Guided worked examples', 'Formative check'] },
          { term: 'First Term', week: 4, topic: `${tpl.topics[0]} — Applied Practice`, subtopics: ['Structured problem solving', 'Class discussion & recap'] },
          { term: 'Second Term', week: 1, topic: tpl.topics[1], subtopics: ['Core principles and visual models', 'Independent exercise set'] },
          { term: 'Third Term', week: 1, topic: tpl.topics[2], subtopics: ['Synthesis and cross-topic connections', 'End-of-session review & assessment prep'] },
        ],
        assessmentCriteria: 'Continuous Assessment 40% (Assignments 15%, Quizzes 15%, Class Participation 10%) + End-of-Term Examination 60%.',
        recommendedReading: tpl.reading,
        teacherUserId: isMathOrSci ? 'usr-teacher-math' : 'usr-teacher-eng',
        teacherName: isMathOrSci ? 'Ustaz Ibrahim Danjuma' : 'Mrs. Amina Bello-Sadiq',
      });

      // Seed structured lesson note + practice exercise for every subject so no class level is empty
      resources.push({
        id: `res-${subjectId}-w1`,
        subjectId,
        classLevelId: level.id,
        term: 'First Term',
        weekNumber: 1,
        title: `Week 1 Lesson Note: ${tpl.topics[0]}`,
        resourceType: 'lesson_note',
        content: [
          `# ${level.name} — ${tpl.title}`,
          `## Topic: ${tpl.topics[0]}`,
          '',
          `### 1. Learning Objectives`,
          ...tpl.objectives.map((o, i) => `${i + 1}. ${o}`),
          '',
          `### 2. Core Explanation`,
          `${tpl.overview} In this first unit for ${level.name}, students establish accurate terminology, work through step-by-step demonstrations, and connect principles directly to the Nigerian National Curriculum (${tpl.nerdcSource}).`,
          '',
          `### 3. Guided Example & Classroom Practice`,
          `- Review the definitions introduced during the live Google Meet session.`,
          `- Complete the Week 1 structured workbook prompts and record your reasoning clearly.`,
          `- Submit questions in the class discussion space before Friday 16:00 WAT / 18:00 AST.`,
          '',
          `### 4. Revision Checklist`,
          `- Can you explain the central concept in your own words?`,
          `- Have you checked your solutions against the assessment rubric?`,
        ].join('\n'),
        sourceAttribution: `${tpl.nerdcSource} (Original SNCL Academy Editorial Material)`,
        versionLabel: 'v1.0 — Reviewed',
        status: 'published',
        createdBy: isMathOrSci ? 'Ustaz Ibrahim Danjuma' : 'Mrs. Amina Bello-Sadiq',
        createdAt: '2026-09-07T08:00:00.000Z',
      });

      resources.push({
        id: `res-${subjectId}-prac`,
        subjectId,
        classLevelId: level.id,
        term: 'First Term',
        weekNumber: 2,
        title: `Practice Exercise & Revision Sheet: ${tpl.topics[0]}`,
        resourceType: 'practice_exercise',
        content: [
          `# Structured Practice Exercise — ${level.name} ${tpl.title}`,
          '',
          `1. Define two primary concepts covered under **${tpl.topics[0]}** and give one practical example from everyday life.`,
          `2. Work through the step-by-step guided problem assigned in class and verify your answer using the checking method taught by your facilitator.`,
          `3. Prepare three revision flashcards summarizing the key rules for this unit ahead of Continuous Assessment 1.`,
          '',
          `**Marking Guide:** Clear reasoning (40%), accuracy (40%), neat presentation and terminology (20%).`,
        ].join('\n'),
        sourceAttribution: 'SNCL Academy Academic Department — Original Practice Material',
        versionLabel: 'v1.0 — Reviewed',
        status: 'published',
        createdBy: isMathOrSci ? 'Ustaz Ibrahim Danjuma' : 'Mrs. Amina Bello-Sadiq',
        createdAt: '2026-09-14T08:00:00.000Z',
      });
    }
  }

  return { subjects, resources };
}

export const INITIAL_CMS_CONTENT: CmsContent = {
  schoolName: 'SNCL ACADEMY',
  tagline: 'Learn · Practice · Excel — Building Knowledge, Shaping Futures',
  heroTitle: 'Quality Virtual Education for Africa, Saudi Arabia & the Arab World.',
  heroSubtitle:
    'SNCL ACADEMY connects children, teenagers, and adult learners across Africa, Saudi Arabia, and Arab nations to live teacher-led classrooms from the comfort of home—supporting families overcoming travel, schedule, or access barriers.',
  heroNotice: 'Admissions open for the 2026/2027 Session · Serving Africa, Saudi Arabia & Arab Nations.',
  aboutHeading: 'Removing Physical Barriers to Structured Education Across Borders',
  aboutBody:
    'Operating from administrative hubs in Riyadh, Saudi Arabia and Kano, Nigeria, SNCL ACADEMY serves diverse African, Saudi, and Arab learners—both school-age children and adult students—who need flexible, safe, and rigorous schooling from home. Our curriculum spans early years through senior secondary (including NERDC-aligned core standards alongside international English, Arabic, and STEM pathways) taught by qualified African and Arab educators.',
  missionStatement:
    'To deliver accessible, flexible, and academically rigorous virtual schooling for children and adult learners across Africa, Saudi Arabia, and Arab nations—right from the comfort of home.',
  visionStatement:
    'To unite African and Arab families under one trusted digital academy where distance, mobility, or local classroom barriers never stand in the way of excellence.',
  registrationFeeNgn: 10000,
  paymentInstructions:
    'Pay the non-refundable ₦10,000 application registration fee (or equivalent SAR/international transfer) using your Application Reference Number as narration, then upload your transfer receipt in the Admissions Tracker for verification by our Finance Office.',
  bankAccountName: 'SNCL ACADEMY EDUCATIONAL SERVICES',
  bankName: 'Jaiz Bank / First Bank Nigeria (Configure Official School Account in CMS)',
  bankAccountNumber: '0000-0000-00 (Update via Super Admin CMS)',
  currentSession: '2026/2027',
  currentTerm: 'First Term',
  promotionPassMark: 50,
  offices: {
    riyadh: {
      city: 'Riyadh',
      country: 'Saudi Arabia',
      address: 'Al Olaya Business District, Administrative Liaison Suite, Riyadh, Kingdom of Saudi Arabia',
      phone: '+966 11 000 4820',
      email: 'riyadh.office@snclacademy.edu.ng',
      hours: 'Sunday – Thursday, 08:00 – 16:00 AST',
    },
    kano: {
      city: 'Kano',
      country: 'Nigeria',
      address: 'Nassarawa GRA Academic & Admissions Office, Kano State, Federal Republic of Nigeria',
      phone: '+234 800 762 5223',
      email: 'kano.office@snclacademy.edu.ng',
      hours: 'Monday – Friday, 08:00 – 16:00 WAT',
    },
  },
  calendarItems: [
    { id: 'cal-1', date: '2026-09-14', term: 'First Term', title: 'Resumption & Virtual Orientation for Kids, Teens & Adults', category: 'Academic' },
    { id: 'cal-2', date: '2026-10-19', term: 'First Term', title: 'First Continuous Assessment Week (CA1)', category: 'Assessment' },
    { id: 'cal-3', date: '2026-10-29', term: 'First Term', title: 'Mid-Term Break & Parent-Teacher Conferencing', category: 'Break' },
    { id: 'cal-4', date: '2026-11-30', term: 'First Term', title: 'First Term Examinations Begin (All Levels)', category: 'Examination' },
    { id: 'cal-5', date: '2026-12-18', term: 'First Term', title: 'Release of Verified Term Report Cards & Vacation', category: 'Results' },
    { id: 'cal-6', date: '2027-01-11', term: 'Second Term', title: 'Second Term Resumption & Tuition Clearance Window', category: 'Academic' },
  ],
  newsItems: [
    {
      id: 'news-1',
      date: '2026-12-15',
      category: 'Admissions',
      title: '2026/2027 Admissions Open Across Africa, Saudi Arabia & Arab Nations',
      summary: 'Children, teens, and adult home-study learners can now enrol online across all 15 school levels with schedules tailored for WAT, AST, and regional time zones.',
    },
    {
      id: 'news-2',
      date: '2026-11-28',
      category: 'Careers',
      title: 'New Remote Teaching & Academic Staff Vacancies Published',
      summary: 'Qualified educators from Saudi Arabia, Arab nations, and across Africa are invited to register via our email-and-password Teacher Recruitment Portal to apply.',
    },
    {
      id: 'news-3',
      date: '2026-11-04',
      category: 'Academic',
      title: 'Evening Live Study Clinics Launched for Working & Adult Learners',
      summary: 'Flexible afternoon and evening sessions help adult learners complete secondary qualifications and core STEM/English mastery from home.',
    },
  ],
  events: [
    {
      id: 'evt-1',
      date: '2027-01-09',
      time: '11:00 WAT / 13:00 AST',
      title: 'Virtual Open House for Families & Adult Learners (Africa & Middle East)',
      location: 'Google Meet — Registered Attendees',
      description: 'Meet our Saudi, Arab, and African faculty, tour the virtual classroom portal, and learn how home-based students thrive without commuting.',
    },
    {
      id: 'evt-2',
      date: '2027-01-23',
      time: '10:00 WAT / 12:00 AST',
      title: 'Educator Recruitment & Virtual Teaching Briefing',
      location: 'SNCL Careers Portal — Live Session',
      description: 'Overview of open teaching roles, online classroom tools, and step-by-step application guidance for prospective staff.',
    },
  ],
  faqs: [
    {
      id: 'faq-1',
      question: 'Who can enrol at SNCL ACADEMY?',
      answer: 'SNCL ACADEMY welcomes students across all of Africa, Saudi Arabia, and Arab nations—including young children (KG1–Primary), teenagers (JSS–SSS), and adult learners who prefer structured online schooling from home or face barriers to attending physical schools.',
    },
    {
      id: 'faq-2',
      question: 'What curriculum does the academy follow?',
      answer: 'Our 15-level structure builds on the rigorous Nigerian National Curriculum (NERDC) core foundation while welcoming diverse international learners with English, Mathematics, Sciences, Digital Literacy, Business, and regional support tracks suited to African, Saudi, and Arab families.',
    },
    {
      id: 'faq-3',
      question: 'How do teachers and staff apply for open vacancies?',
      answer: 'Visit the Careers / Teacher Portal page to view open teaching and staff vacancies. Candidates must register using a standard email address and password (automatic Google Sign-In is intentionally disabled for recruitment accounts) and submit their CV and credentials.',
    },
    {
      id: 'faq-4',
      question: 'How much is the admission application registration fee?',
      answer: 'The initial student application registration fee is ₦10,000 (or international equivalent). Registration fees are tracked separately from termly school tuition and verified manually by our Finance Office.',
    },
    {
      id: 'faq-5',
      question: 'Can adult learners and students outside Nigeria participate comfortably?',
      answer: 'Yes. With administrative hubs in Riyadh (Saudi Arabia) and Kano (Nigeria), our live classes and recorded study notes accommodate West Africa (WAT), East Africa (EAT), Gulf/Saudi Arabia (AST), and neighboring Arab time zones.',
    },
  ],
  documentTemplates: {
    letterheadSubtitle: 'Learn · Practice · Excel — Virtual Academy for Africa, Saudi Arabia & Arab Nations (Riyadh · Kano)',
    principalName: 'Dr. Sadiq Abdullahi',
    principalTitle: 'Principal & Head of Academics',
    registrarName: 'Hajiya Maryam Musa',
    footerDisclaimer: 'This official school document is generated directly from verified SNCL ACADEMY academic and finance records. Authenticity may be confirmed using the printed Document Verification Code.',
  },
};

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  type AcademicGroup,
  type ExamCategory,
  type InstitutionType,
  type PaperStatus,
  type QuestionLanguage,
  type SectionRuleType,
  type SolutionMethodType,
} from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to run the seed");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

type InstitutionSeed = {
  slug: string;
  shortCode: string;
  nameBn: string;
  nameEn: string;
  category: ExamCategory;
  institutionType: InstitutionType;
  logoUrl?: string | null;
};

// Super-compressed 128x128 WebP crests live in public/logos/<slug>.webp.
// Clusters (ckruet, gst) stay null and use their shortCode monogram fallback.
const institutions: InstitutionSeed[] = [
  { slug: "du", shortCode: "DU", nameBn: "ঢাকা বিশ্ববিদ্যালয়", nameEn: "University of Dhaka", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/du.webp" },
  { slug: "ju", shortCode: "JU", nameBn: "জাহাঙ্গীরনগর বিশ্ববিদ্যালয়", nameEn: "Jahangirnagar University", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/ju.webp" },
  { slug: "ru", shortCode: "RU", nameBn: "রাজশাহী বিশ্ববিদ্যালয়", nameEn: "University of Rajshahi", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/ru.webp" },
  { slug: "cu", shortCode: "CU", nameBn: "চট্টগ্রাম বিশ্ববিদ্যালয়", nameEn: "University of Chittagong", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/cu.webp" },
  { slug: "buet", shortCode: "BUET", nameBn: "বাংলাদেশ প্রকৌশল বিশ্ববিদ্যালয়", nameEn: "Bangladesh University of Engineering and Technology", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/buet.webp" },
  { slug: "ruet", shortCode: "RUET", nameBn: "রাজশাহী প্রকৌশল ও প্রযুক্তি বিশ্ববিদ্যালয়", nameEn: "Rajshahi University of Engineering & Technology", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/ruet.webp" },
  { slug: "kuet", shortCode: "KUET", nameBn: "খুলনা প্রকৌশল ও প্রযুক্তি বিশ্ববিদ্যালয়", nameEn: "Khulna University of Engineering & Technology", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/kuet.webp" },
  { slug: "cuet", shortCode: "CUET", nameBn: "চট্টগ্রাম প্রকৌশল ও প্রযুক্তি বিশ্ববিদ্যালয়", nameEn: "Chittagong University of Engineering & Technology", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/cuet.webp" },
  { slug: "ckruet", shortCode: "CKRUET", nameBn: "ক্লাস্টার: রুয়েট–কুয়েট–চুয়েট", nameEn: "CKRUET Cluster", category: "ADMISSION", institutionType: "CLUSTER" },
  { slug: "gst", shortCode: "GST", nameBn: "গুচ্ছ সাধারণ বিশ্ববিদ্যালয়", nameEn: "General State Universities Cluster (GST)", category: "ADMISSION", institutionType: "CLUSTER" },
  { slug: "jnu", shortCode: "JnU", nameBn: "জগন্নাথ বিশ্ববিদ্যালয়", nameEn: "Jagannath University", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/jnu.webp" },
  { slug: "sust", shortCode: "SUST", nameBn: "শাহজালাল বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়", nameEn: "Shahjalal University of Science and Technology", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/sust.webp" },
  { slug: "ku", shortCode: "KU", nameBn: "খুলনা বিশ্ববিদ্যালয়", nameEn: "Khulna University", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/ku.webp" },
  { slug: "hstu", shortCode: "HSTU", nameBn: "হাজী মোহাম্মদ দানেশ বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়", nameEn: "Hajee Mohammad Danesh Science and Technology University", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/hstu.webp" },
  { slug: "cou", shortCode: "CoU", nameBn: "কুমিল্লা বিশ্ববিদ্যালয়", nameEn: "Comilla University", category: "ADMISSION", institutionType: "UNIVERSITY", logoUrl: "/logos/cou.webp" },
  { slug: "medical", shortCode: "MED", nameBn: "মেডিকেল ও ডেন্টাল ভর্তি পরীক্ষা", nameEn: "Medical & Dental Admission (MBBS/BDS)", category: "ADMISSION", institutionType: "NATIONAL_AUTHORITY", logoUrl: "/logos/medical.webp" },
  { slug: "dhaka-board", shortCode: "DB", nameBn: "ঢাকা শিক্ষা বোর্ড", nameEn: "Dhaka Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/dhaka-board.webp" },
  { slug: "chattogram-board", shortCode: "CB", nameBn: "চট্টগ্রাম শিক্ষা বোর্ড", nameEn: "Chattogram Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/chattogram-board.webp" },
  { slug: "rajshahi-board", shortCode: "RB", nameBn: "রাজশাহী শিক্ষা বোর্ড", nameEn: "Rajshahi Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/rajshahi-board.webp" },
  { slug: "khulna-board", shortCode: "KB", nameBn: "খুলনা শিক্ষা বোর্ড", nameEn: "Khulna Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/khulna-board.webp" },
  { slug: "barishal-board", shortCode: "BB", nameBn: "বরিশাল শিক্ষা বোর্ড", nameEn: "Barishal Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/barishal-board.webp" },
  { slug: "sylhet-board", shortCode: "SB", nameBn: "সিলেট শিক্ষা বোর্ড", nameEn: "Sylhet Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/sylhet-board.webp" },
  { slug: "dinajpur-board", shortCode: "DinB", nameBn: "দিনাজপুর শিক্ষা বোর্ড", nameEn: "Dinajpur Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/dinajpur-board.webp" },
  { slug: "mymensingh-board", shortCode: "MB", nameBn: "ময়মনসিংহ শিক্ষা বোর্ড", nameEn: "Mymensingh Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/mymensingh-board.webp" },
  { slug: "cumilla-board", shortCode: "CumB", nameBn: "কুমিল্লা শিক্ষা বোর্ড", nameEn: "Cumilla Education Board", category: "HSC", institutionType: "EDUCATION_BOARD", logoUrl: "/logos/cumilla-board.webp" },
];

const memberships: Array<{ clusterSlug: string; memberSlug: string; fromSession: string; toSession: string | null }> = [
  // CKRUET combined exam era; dissolved again from 2024-25 onward.
  { clusterSlug: "ckruet", memberSlug: "ruet", fromSession: "2021-22", toSession: "2023-24" },
  { clusterSlug: "ckruet", memberSlug: "kuet", fromSession: "2021-22", toSession: "2023-24" },
  { clusterSlug: "ckruet", memberSlug: "cuet", fromSession: "2021-22", toSession: "2023-24" },
  // Five GST universities that exited after 2023-24.
  { clusterSlug: "gst", memberSlug: "jnu", fromSession: "2020-21", toSession: "2023-24" },
  { clusterSlug: "gst", memberSlug: "sust", fromSession: "2020-21", toSession: "2023-24" },
  { clusterSlug: "gst", memberSlug: "ku", fromSession: "2020-21", toSession: "2023-24" },
  { clusterSlug: "gst", memberSlug: "hstu", fromSession: "2020-21", toSession: "2023-24" },
  { clusterSlug: "gst", memberSlug: "cou", fromSession: "2020-21", toSession: "2023-24" },
];

type SubjectSeed = {
  slug: string;
  nameBn: string;
  nameEn: string;
  applicableGroups: AcademicGroup[];
  chapters: string[];
};

const subjects: SubjectSeed[] = [
  {
    slug: "physics",
    nameBn: "পদার্থবিজ্ঞান",
    nameEn: "Physics",
    applicableGroups: ["SCIENCE"],
    chapters: ["ভেক্টর", "নিউটনীয় বলবিদ্যা", "কাজ, শক্তি ও ক্ষমতা", "তাপগতিবিদ্যা", "আধুনিক পদার্থবিজ্ঞানের সূচনা", "সরল ছন্দিত স্পন্দন ও তরঙ্গ"],
  },
  {
    slug: "chemistry",
    nameBn: "রসায়ন",
    nameEn: "Chemistry",
    applicableGroups: ["SCIENCE"],
    chapters: ["রসায়নের ধারণা", "পরমাণুর গঠন", "মৌলের পর্যায়বৃত্ত ধর্ম", "রাসায়নিক বন্ধন", "জারণ–বিজারণ ও রাসায়নিক বিক্রিয়া"],
  },
  {
    slug: "mathematics",
    nameBn: "উচ্চতর গণিত",
    nameEn: "Higher Mathematics",
    applicableGroups: ["SCIENCE"],
    chapters: ["ম্যাট্রিক্স ও নির্ণায়ক", "ভেক্টর", "ত্রিকোণমিতি", "ক্যালকুলাস", "জটিল সংখ্যা"],
  },
  {
    slug: "biology",
    nameBn: "জীববিজ্ঞান",
    nameEn: "Biology",
    applicableGroups: ["SCIENCE"],
    chapters: ["কোষ ও এর গঠন", "কোষ বিভাজন", "জীবের পরিবেশ", "মানব শারীরতত্ত্ব"],
  },
  {
    slug: "bangla",
    nameBn: "বাংলা",
    nameEn: "Bangla",
    applicableGroups: ["SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"],
    chapters: ["গদ্য", "পদ্য", "উপন্যাস ও নাটক"],
  },
  {
    slug: "english",
    nameBn: "ইংরেজি",
    nameEn: "English",
    applicableGroups: ["SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"],
    chapters: ["Grammar", "Comprehension"],
  },
  {
    slug: "ict",
    nameBn: "তথ্য ও যোগাযোগ প্রযুক্তি",
    nameEn: "Information and Communication Technology",
    applicableGroups: ["SCIENCE"],
    chapters: ["তথ্য ও যোগাযোগ প্রযুক্তি ও আমাদের বাংলাদেশ", "কম্পিউটার নেটওয়ার্ক", "ডেটাবেজ ব্যবস্থাপনা"],
  },
  {
    slug: "general-knowledge",
    nameBn: "সাধারণ জ্ঞান",
    nameEn: "General Knowledge",
    applicableGroups: ["SCIENCE", "HUMANITIES", "BUSINESS_STUDIES"],
    chapters: ["বাংলাদেশ বিষয়াবলি", "আন্তর্জাতিক বিষয়াবলি"],
  },
];

type SeedSolution = {
  methodType: SolutionMethodType;
  titleBn: string;
  contentText: string;
  isPrimary?: boolean;
};

type SeedQuestion = {
  questionNo: number;
  bodyText: string;
  options: Array<{ key: string; text: string; imageUrl: string | null }>;
  correctKey: string;
  chapterOrderNo?: number;
  solutions: SeedSolution[];
};

type SeedSection = {
  subjectSlug: string;
  titleBn: string;
  questionCount: number;
  maxAnswerableCount?: number;
  marksPerQuestion: string;
  negativeMark: string;
  passMark?: string;
  sortOrder?: number;
  questions?: SeedQuestion[];
};

type SeedGroup = {
  titleBn: string;
  applicantStream?: AcademicGroup;
  ruleType: SectionRuleType;
  pickCount?: number;
  sortOrder?: number;
  sections: SeedSection[];
};

type SeedPaper = {
  institutionSlug: string;
  unitOrGroup: string;
  sessionLabel: string;
  shiftLabel?: string;
  examStage?: string;
  targetGroups: AcademicGroup[];
  language?: QuestionLanguage;
  mcqDurationMinutes: number;
  totalPrintedQuestions: number;
  maxAnswerableQuestions: number;
  totalMcqMarks: string;
  overallPassMark?: string;
  secondTimerPenalty?: string;
  admittedSecondTimerPenalty?: string;
  hasWrittenPartSkipped?: boolean;
  sourceNoteBn?: string;
  status?: PaperStatus;
  sectionGroups: SeedGroup[];
};

// Sample academic questions only (not copied from copyrighted past papers).
// Full papers arrive later through the admin import pipeline.
const papers: SeedPaper[] = [
  {
    institutionSlug: "du",
    unitOrGroup: "Ka Unit",
    sessionLabel: "2024-25",
    targetGroups: ["SCIENCE"],
    mcqDurationMinutes: 45,
    totalPrintedQuestions: 90,
    maxAnswerableQuestions: 60,
    totalMcqMarks: "60.000",
    hasWrittenPartSkipped: true,
    sourceNoteBn: "ঢাকা বিশ্ববিদ্যালয় 'ক' ইউনিট: পদার্থ ও রসায়ন আবশ্যক, গণিত/জীববিজ্ঞান/বাংলা/ইংরেজি থেকে যেকোনো ২টি পূর্ণ ঐচ্ছিক।",
    status: "PUBLISHED",
    sectionGroups: [
      {
        titleBn: "আবশ্যকীয় অংশ",
        ruleType: "MANDATORY",
        sortOrder: 0,
        sections: [
          {
            subjectSlug: "physics",
            titleBn: "পদার্থবিজ্ঞান",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 0,
            questions: [
              {
                questionNo: 1,
                bodyText: "একটি বস্তুকে অনুভূমিকের সাথে $30^\\circ$ কোণে $20\\,\\text{m/s}$ বেগে নিক্ষেপ করা হলে তার সর্বোচ্চ উচ্চতা কত? ($g = 10\\,\\text{m/s}^2$)",
                options: [
                  { key: "ক", text: "$5\\,\\text{m}$", imageUrl: null },
                  { key: "খ", text: "$10\\,\\text{m}$", imageUrl: null },
                  { key: "গ", text: "$15\\,\\text{m}$", imageUrl: null },
                  { key: "ঘ", text: "$20\\,\\text{m}$", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 2,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "$H = \\frac{(u\\sin\\theta)^2}{2g} = \\frac{(20\\sin 30^\\circ)^2}{2 \\times 10} = \\frac{100}{20} = 5\\,\\text{m}$",
                    isPrimary: true,
                  },
                  {
                    methodType: "SHORTCUT",
                    titleBn: "শর্টকাট",
                    contentText: "সর্বোচ্চ উচ্চতা $= \\frac{u^2\\sin^2\\theta}{2g}$; এখানে $\\sin 30^\\circ = 0.5$, তাই $H = 5\\,\\text{m}$।",
                  },
                ],
              },
              {
                questionNo: 2,
                bodyText: "SI এককে প্লাঙ্কের ধ্রুবকের একক কোনটি?",
                options: [
                  { key: "ক", text: "$\\text{J}\\cdot\\text{s}$", imageUrl: null },
                  { key: "খ", text: "$\\text{J/s}$", imageUrl: null },
                  { key: "গ", text: "$\\text{N}\\cdot\\text{m}$", imageUrl: null },
                  { key: "ঘ", text: "$\\text{kg}\\cdot\\text{m/s}$", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 5,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "$E = hf \\Rightarrow h = \\frac{E}{f}$; শক্তির একক জুল ও কম্পাঙ্কের একক হার্জ ($\\text{s}^{-1}$), তাই $h$-এর একক $\\text{J}\\cdot\\text{s}$।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "chemistry",
            titleBn: "রসায়ন",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 1,
            questions: [
              {
                questionNo: 1,
                bodyText: "নিচের কোনটি তীব্র জারক পদার্থ?",
                options: [
                  { key: "ক", text: "অম্লীয় $\\text{KMnO}_4$", imageUrl: null },
                  { key: "খ", text: "$\\text{NaCl}$", imageUrl: null },
                  { key: "গ", text: "$\\text{H}_2\\text{O}$", imageUrl: null },
                  { key: "ঘ", text: "$\\text{CuSO}_4$", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 5,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "অম্লীয় মাধ্যমে $\\text{KMnO}_4$ সহজে ইলেকট্রন গ্রহণ করে $\\text{Mn}^{2+}$-এ পরিণত হয়, তাই এটি তীব্র জারক।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        titleBn: "ঐচ্ছিক অংশ (যেকোনো ২টি)",
        ruleType: "ELECTIVE_PICK_N",
        pickCount: 2,
        sortOrder: 1,
        sections: [
          {
            subjectSlug: "mathematics",
            titleBn: "উচ্চতর গণিত",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 0,
            questions: [
              {
                questionNo: 1,
                bodyText: "$\\int_0^1 x^2\\,dx$ এর মান কত?",
                options: [
                  { key: "ক", text: "$\\frac{1}{3}$", imageUrl: null },
                  { key: "খ", text: "$\\frac{1}{2}$", imageUrl: null },
                  { key: "গ", text: "$1$", imageUrl: null },
                  { key: "ঘ", text: "$\\frac{2}{3}$", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 4,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "$\\int_0^1 x^2\\,dx = \\left[\\frac{x^3}{3}\\right]_0^1 = \\frac{1}{3}$।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "biology",
            titleBn: "জীববিজ্ঞান",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 1,
          },
          {
            subjectSlug: "bangla",
            titleBn: "বাংলা",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 2,
          },
          {
            subjectSlug: "english",
            titleBn: "ইংরেজি",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 3,
          },
        ],
      },
    ],
  },
  {
    institutionSlug: "ju",
    unitOrGroup: "A Unit",
    sessionLabel: "2025-26",
    shiftLabel: "Shift 1",
    targetGroups: ["SCIENCE"],
    mcqDurationMinutes: 55,
    totalPrintedQuestions: 80,
    maxAnswerableQuestions: 80,
    totalMcqMarks: "80.000",
    sourceNoteBn: "জাহাঙ্গীরনগর বিশ্ববিদ্যালয় 'এ' ইউনিট (২০২৫-২৬): ৮০টি MCQ, প্রতি প্রশ্নে ১.০০ নম্বর, মোট ৮০ নম্বর (নেগেটিভ -০.২০)।",
    status: "PUBLISHED",
    sectionGroups: [
      {
        titleBn: "এমসিকিউ অংশ",
        ruleType: "MANDATORY",
        sortOrder: 0,
        sections: [
          {
            subjectSlug: "mathematics",
            titleBn: "উচ্চতর গণিত",
            questionCount: 22,
            marksPerQuestion: "1.000",
            negativeMark: "0.200",
            sortOrder: 0,
            questions: [
              {
                questionNo: 1,
                bodyText: "যদি $z = 1 + i$ হয়, তবে $z^2$ এর মান কত?",
                options: [
                  { key: "ক", text: "$2i$", imageUrl: null },
                  { key: "খ", text: "$2$", imageUrl: null },
                  { key: "গ", text: "$1 + i$", imageUrl: null },
                  { key: "ঘ", text: "$-2i$", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 5,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "$(1+i)^2 = 1 + 2i + i^2 = 1 + 2i - 1 = 2i$।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "physics",
            titleBn: "পদার্থবিজ্ঞান",
            questionCount: 22,
            marksPerQuestion: "1.000",
            negativeMark: "0.200",
            sortOrder: 1,
            questions: [
              {
                questionNo: 1,
                bodyText: "একটি সরল দোলকের দৈর্ঘ্য ৪ গুণ করলে এর দোলনকাল কত গুণ হবে?",
                options: [
                  { key: "ক", text: "২ গুণ", imageUrl: null },
                  { key: "খ", text: "৪ গুণ", imageUrl: null },
                  { key: "গ", text: "$\\frac{1}{2}$ গুণ", imageUrl: null },
                  { key: "ঘ", text: "$\\frac{1}{4}$ গুণ", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 6,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "$T = 2\\pi\\sqrt{\\frac{l}{g}}$, তাই $T \\propto \\sqrt{l}$। দৈর্ঘ্য ৪ গুণ হলে দোলনকাল $\\sqrt{4} = 2$ গুণ হবে।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "chemistry",
            titleBn: "রসায়ন",
            questionCount: 22,
            marksPerQuestion: "1.000",
            negativeMark: "0.200",
            sortOrder: 2,
          },
          {
            subjectSlug: "ict",
            titleBn: "তথ্য ও যোগাযোগ প্রযুক্তি",
            questionCount: 8,
            marksPerQuestion: "1.000",
            negativeMark: "0.200",
            sortOrder: 3,
            questions: [
              {
                questionNo: 1,
                bodyText: "নিচের কোনটি ইনপুট ডিভাইস?",
                options: [
                  { key: "ক", text: "প্রিন্টার", imageUrl: null },
                  { key: "খ", text: "মাইক্রোফোন", imageUrl: null },
                  { key: "গ", text: "স্পিকার", imageUrl: null },
                  { key: "ঘ", text: "মনিটর", imageUrl: null },
                ],
                correctKey: "খ",
                chapterOrderNo: 1,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "মাইক্রোফোন শব্দকে বৈদ্যুতিক সংকেতে রূপান্তর করে কম্পিউটারে পাঠায়, তাই এটি ইনপুট ডিভাইস।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "bangla",
            titleBn: "বাংলা",
            questionCount: 3,
            marksPerQuestion: "1.000",
            negativeMark: "0.200",
            sortOrder: 4,
          },
          {
            subjectSlug: "english",
            titleBn: "ইংরেজি",
            questionCount: 3,
            marksPerQuestion: "1.000",
            negativeMark: "0.200",
            sortOrder: 5,
          },
        ],
      },
    ],
  },
  {
    institutionSlug: "medical",
    unitOrGroup: "MBBS/BDS",
    sessionLabel: "2024-25",
    targetGroups: ["SCIENCE"],
    mcqDurationMinutes: 60,
    totalPrintedQuestions: 100,
    maxAnswerableQuestions: 100,
    totalMcqMarks: "100.000",
    overallPassMark: "40.000",
    secondTimerPenalty: "3.000",
    admittedSecondTimerPenalty: "5.000",
    sourceNoteBn: "মেডিকেল ও ডেন্টাল ভর্তি পরীক্ষা: দ্বিতীয়বার পরীক্ষার্থীর জন্য ৩ নম্বর ও ইতোপূর্বে ভর্তি হওয়া পরীক্ষার্থীর জন্য ৫ নম্বর কর্তন।",
    status: "PUBLISHED",
    sectionGroups: [
      {
        titleBn: "এমসিকিউ অংশ",
        ruleType: "MANDATORY",
        sortOrder: 0,
        sections: [
          {
            subjectSlug: "biology",
            titleBn: "জীববিজ্ঞান",
            questionCount: 30,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 0,
            questions: [
              {
                questionNo: 1,
                bodyText: "কোষের শক্তিঘর বলা হয় কোনটিকে?",
                options: [
                  { key: "ক", text: "মাইটোকন্ড্রিয়া", imageUrl: null },
                  { key: "খ", text: "রাইবোসোম", imageUrl: null },
                  { key: "গ", text: "গলজি বস্তু", imageUrl: null },
                  { key: "ঘ", text: "লাইসোসোম", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 1,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "মাইটোকন্ড্রিয়ায় শ্বসন প্রক্রিয়ার মাধ্যমে ATP তৈরি হয়, তাই একে কোষের শক্তিঘর বলা হয়।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "chemistry",
            titleBn: "রসায়ন",
            questionCount: 25,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 1,
            questions: [
              {
                questionNo: 1,
                bodyText: "কোনো দ্রবণের pH এর মান 7 হলে দ্রবণটি—",
                options: [
                  { key: "ক", text: "অম্লীয়", imageUrl: null },
                  { key: "খ", text: "ক্ষারীয়", imageUrl: null },
                  { key: "গ", text: "নিরপেক্ষ", imageUrl: null },
                  { key: "ঘ", text: "উভয়ধর্মী", imageUrl: null },
                ],
                correctKey: "গ",
                chapterOrderNo: 1,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "$25^\\circ\\text{C}$-এ $\\text{pH} = 7$ হলে $[\\text{H}^+] = [\\text{OH}^-]$, তাই দ্রবণটি নিরপেক্ষ।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "physics",
            titleBn: "পদার্থবিজ্ঞান",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 2,
          },
          {
            subjectSlug: "english",
            titleBn: "ইংরেজি",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 3,
            questions: [
              {
                questionNo: 1,
                bodyText: "Choose the correct spelling.",
                options: [
                  { key: "ক", text: "accomodate", imageUrl: null },
                  { key: "খ", text: "accommodate", imageUrl: null },
                  { key: "গ", text: "acommodate", imageUrl: null },
                  { key: "ঘ", text: "accomodete", imageUrl: null },
                ],
                correctKey: "খ",
                chapterOrderNo: 1,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "Explanation",
                    contentText: "The correct spelling is **accommodate** (double c, double m).",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
          {
            subjectSlug: "general-knowledge",
            titleBn: "সাধারণ জ্ঞান",
            questionCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.250",
            sortOrder: 4,
            questions: [
              {
                questionNo: 1,
                bodyText: "বাংলাদেশের জাতীয় পতাকার রং কোনটি?",
                options: [
                  { key: "ক", text: "সবুজ ও লাল", imageUrl: null },
                  { key: "খ", text: "লাল ও সাদা", imageUrl: null },
                  { key: "গ", text: "নীল ও সাদা", imageUrl: null },
                  { key: "ঘ", text: "সবুজ ও সাদা", imageUrl: null },
                ],
                correctKey: "ক",
                chapterOrderNo: 1,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "বাংলাদেশের জাতীয় পতাকার পটভূমি সবুজ এবং মাঝের বৃত্তটি লাল।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    institutionSlug: "dhaka-board",
    unitOrGroup: "Physics 1st Paper",
    sessionLabel: "2022",
    targetGroups: ["SCIENCE"],
    mcqDurationMinutes: 25,
    totalPrintedQuestions: 25,
    maxAnswerableQuestions: 15,
    totalMcqMarks: "15.000",
    sourceNoteBn: "HSC ২০২২ (কোভিড সংক্ষিপ্ত সিলেবাস): ২৫টি প্রশ্ন থেকে যেকোনো ১৫টির উত্তর।",
    status: "PUBLISHED",
    sectionGroups: [
      {
        titleBn: "এমসিকিউ অংশ",
        ruleType: "MANDATORY",
        sortOrder: 0,
        sections: [
          {
            subjectSlug: "physics",
            titleBn: "পদার্থবিজ্ঞান ১ম পত্র",
            questionCount: 25,
            maxAnswerableCount: 15,
            marksPerQuestion: "1.000",
            negativeMark: "0.000",
            sortOrder: 0,
            questions: [
              {
                questionNo: 1,
                bodyText: "একটি বস্তুর ভর $2\\,\\text{kg}$ এবং বেগ $3\\,\\text{m/s}$ হলে এর গতিশক্তি কত?",
                options: [
                  { key: "ক", text: "$6\\,\\text{J}$", imageUrl: null },
                  { key: "খ", text: "$9\\,\\text{J}$", imageUrl: null },
                  { key: "গ", text: "$12\\,\\text{J}$", imageUrl: null },
                  { key: "ঘ", text: "$18\\,\\text{J}$", imageUrl: null },
                ],
                correctKey: "খ",
                chapterOrderNo: 3,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "$E_k = \\frac{1}{2}mv^2 = \\frac{1}{2} \\times 2 \\times 3^2 = 9\\,\\text{J}$।",
                    isPrimary: true,
                  },
                ],
              },
              {
                questionNo: 2,
                bodyText: "কাজের একক কোনটি?",
                options: [
                  { key: "ক", text: "নিউটন", imageUrl: null },
                  { key: "খ", text: "জুল", imageUrl: null },
                  { key: "গ", text: "ওয়াট", imageUrl: null },
                  { key: "ঘ", text: "প্যাসকেল", imageUrl: null },
                ],
                correctKey: "খ",
                chapterOrderNo: 3,
                solutions: [
                  {
                    methodType: "STANDARD",
                    titleBn: "মূল পদ্ধতি",
                    contentText: "কাজের SI একক জুল ($\\text{J}$); $1\\,\\text{J} = 1\\,\\text{N}\\cdot\\text{m}$।",
                    isPrimary: true,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

async function main() {
  const institutionIds = new Map<string, number>();
  for (const item of institutions) {
    const row = await prisma.institution.upsert({
      where: { slug: item.slug },
      update: {
        shortCode: item.shortCode,
        nameBn: item.nameBn,
        nameEn: item.nameEn,
        category: item.category,
        institutionType: item.institutionType,
        logoUrl: item.logoUrl ?? null,
      },
      create: {
        ...item,
        logoUrl: item.logoUrl ?? null,
      },
    });
    institutionIds.set(item.slug, row.id);
  }

  for (const item of memberships) {
    const clusterId = institutionIds.get(item.clusterSlug);
    const memberInstitutionId = institutionIds.get(item.memberSlug);
    if (!clusterId || !memberInstitutionId) {
      throw new Error(`Unknown institution in membership: ${item.clusterSlug} -> ${item.memberSlug}`);
    }
    await prisma.clusterMembership.upsert({
      where: {
        clusterId_memberInstitutionId_fromSession: {
          clusterId,
          memberInstitutionId,
          fromSession: item.fromSession,
        },
      },
      update: { toSession: item.toSession },
      create: {
        clusterId,
        memberInstitutionId,
        fromSession: item.fromSession,
        toSession: item.toSession,
      },
    });
  }

  const subjectIds = new Map<string, number>();
  const chapterIds = new Map<string, number>();
  for (const item of subjects) {
    const subject = await prisma.subject.upsert({
      where: { slug: item.slug },
      update: {
        nameBn: item.nameBn,
        nameEn: item.nameEn,
        applicableGroups: item.applicableGroups,
      },
      create: {
        slug: item.slug,
        nameBn: item.nameBn,
        nameEn: item.nameEn,
        applicableGroups: item.applicableGroups,
      },
    });
    subjectIds.set(item.slug, subject.id);

    for (const [index, chapterName] of item.chapters.entries()) {
      const orderNo = index + 1;
      const chapter = await prisma.chapter.upsert({
        where: { subjectId_orderNo: { subjectId: subject.id, orderNo } },
        update: { nameBn: chapterName },
        create: { subjectId: subject.id, orderNo, nameBn: chapterName },
      });
      chapterIds.set(`${item.slug}:${orderNo}`, chapter.id);
    }
  }

  for (const paper of papers) {
    const institutionId = institutionIds.get(paper.institutionSlug);
    if (!institutionId) {
      throw new Error(`Unknown institution in paper: ${paper.institutionSlug}`);
    }
    const shiftLabel = paper.shiftLabel ?? "Main";
    const paperData = {
      unitOrGroup: paper.unitOrGroup,
      sessionLabel: paper.sessionLabel,
      shiftLabel,
      examStage: paper.examStage ?? "MAIN_MCQ",
      targetGroups: paper.targetGroups,
      language: paper.language ?? ("BN" as const),
      mcqDurationMinutes: paper.mcqDurationMinutes,
      totalPrintedQuestions: paper.totalPrintedQuestions,
      maxAnswerableQuestions: paper.maxAnswerableQuestions,
      totalMcqMarks: paper.totalMcqMarks,
      overallPassMark: paper.overallPassMark ?? null,
      secondTimerPenalty: paper.secondTimerPenalty ?? null,
      admittedSecondTimerPenalty: paper.admittedSecondTimerPenalty ?? null,
      hasWrittenPartSkipped: paper.hasWrittenPartSkipped ?? false,
      sourceNoteBn: paper.sourceNoteBn ?? null,
      status: paper.status ?? ("DRAFT" as const),
    };

    const existing = await prisma.examPaper.findUnique({
      where: {
        institutionId_unitOrGroup_sessionLabel_shiftLabel: {
          institutionId,
          unitOrGroup: paper.unitOrGroup,
          sessionLabel: paper.sessionLabel,
          shiftLabel,
        },
      },
    });

    let paperId: number;
    if (existing) {
      await prisma.examPaper.update({ where: { id: existing.id }, data: paperData });
      // Seed papers are sample data: rebuild their sections on every run so the seed stays idempotent.
      await prisma.examSectionGroup.deleteMany({ where: { paperId: existing.id } });
      paperId = existing.id;
    } else {
      const created = await prisma.examPaper.create({
        data: { ...paperData, institutionId },
      });
      paperId = created.id;
    }

    for (const group of paper.sectionGroups) {
      await prisma.examSectionGroup.create({
        data: {
          paperId,
          titleBn: group.titleBn,
          applicantStream: group.applicantStream ?? null,
          ruleType: group.ruleType,
          pickCount: group.pickCount ?? null,
          sortOrder: group.sortOrder ?? 0,
          sections: {
            create: group.sections.map((section) => {
              const subjectId = subjectIds.get(section.subjectSlug);
              if (!subjectId) {
                throw new Error(`Unknown subject in seed: ${section.subjectSlug}`);
              }
              return {
                subjectId,
                titleBn: section.titleBn,
                questionCount: section.questionCount,
                maxAnswerableCount: section.maxAnswerableCount ?? null,
                marksPerQuestion: section.marksPerQuestion,
                negativeMark: section.negativeMark,
                passMark: section.passMark ?? null,
                sortOrder: section.sortOrder ?? 0,
                questions: {
                  create: (section.questions ?? []).map((question) => {
                    const chapterId =
                      question.chapterOrderNo === undefined
                        ? null
                        : chapterIds.get(`${section.subjectSlug}:${question.chapterOrderNo}`) ?? null;
                    return {
                      subjectId,
                      chapterId,
                      questionNo: question.questionNo,
                      bodyText: question.bodyText,
                      optionsJson: question.options,
                      correctKey: question.correctKey,
                      solutions: {
                        create: question.solutions.map((solution, index) => ({
                          methodType: solution.methodType,
                          titleBn: solution.titleBn,
                          contentText: solution.contentText,
                          isPrimary: solution.isPrimary ?? index === 0,
                          sortOrder: index,
                        })),
                      },
                    };
                  }),
                },
              };
            }),
          },
        },
      });
    }
  }

  const [institutionCount, membershipCount, subjectCount, chapterCount, paperCount, questionCount] =
    await Promise.all([
      prisma.institution.count(),
      prisma.clusterMembership.count(),
      prisma.subject.count(),
      prisma.chapter.count(),
      prisma.examPaper.count(),
      prisma.question.count(),
    ]);

  console.log(
    `Seed complete: ${institutionCount} institutions, ${membershipCount} cluster memberships, ` +
      `${subjectCount} subjects, ${chapterCount} chapters, ${paperCount} papers, ${questionCount} questions`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

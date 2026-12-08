export interface ClassProgram {
  slug: string;
  name: string;
  ageGroup: string;
  category: 'Kindergarten' | 'Primary' | 'STEM & Senior';
  accentBg: string;
  accentText: string;
  badgeColor: string;
  schedule: string;
  batchSize: string;
  teacher: string;
  quarterlyFee: number;
  image: string;
  summary: string;
  curriculum: string[];
  dailyRoutine: Array<{ time: string; activity: string }>;
}

export interface TeacherProfile {
  id: string;
  name: string;
  role: string;
  department: 'Kindergarten' | 'STEM' | 'Arts & Sports';
  experience: string;
  qualification: string;
  bio: string;
  officeHours: string;
  avatarColor: string;
}

export const CLASS_PROGRAMS: ClassProgram[] = [
  {
    slug: 'play-group',
    name: 'Play Group',
    ageGroup: '2 – 3 Years',
    category: 'Kindergarten',
    accentBg: 'bg-rose-500',
    accentText: 'text-rose-600',
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
    schedule: 'Mon – Fri • 09:00 AM – 12:00 PM',
    batchSize: '14 Kids (2 Teachers + 1 Caregiver)',
    teacher: 'Sarah Johnson',
    quarterlyFee: 14500,
    image: '/images/hero-kids.jpg',
    summary: 'Gentle sensory discovery, music circle time, Montessori wooden toys, and cushioned outdoor play.',
    curriculum: ['Sensory & Motor Play', 'Phonics Songs & Storytelling', 'Color & Shape Recognition', 'Social Sharing & Circle Time'],
    dailyRoutine: [
      { time: '09:00 AM', activity: 'Warm Welcome & Morning Circle Songs' },
      { time: '09:45 AM', activity: 'Montessori Sensory Blocks & Finger Painting' },
      { time: '10:45 AM', activity: 'Healthy Snack & Supervised Play Park Time' },
      { time: '11:30 AM', activity: 'Puppet Story & Home Pack-Up' },
    ],
  },
  {
    slug: 'nursery',
    name: 'Nursery',
    ageGroup: '3 – 4 Years',
    category: 'Kindergarten',
    accentBg: 'bg-lime-500',
    accentText: 'text-lime-700',
    badgeColor: 'bg-lime-50 text-lime-800 border-lime-200',
    schedule: 'Mon – Fri • 08:45 AM – 12:30 PM',
    batchSize: '18 Kids (2 Teachers)',
    teacher: 'Emma Wilson',
    quarterlyFee: 15200,
    image: '/images/teachers-class.jpg',
    summary: 'Joyful pre-literacy, nature gardening, expressive art, and guided playground balance activities.',
    curriculum: ['Jolly Phonics Foundations', 'Number Sense 1–20', 'Nature & Garden Discovery', 'Rhythm, Dance & Clay Art'],
    dailyRoutine: [
      { time: '08:45 AM', activity: 'Morning Mindfulness & Weather Calendar' },
      { time: '09:30 AM', activity: 'Phonics Play & Alphabet Tracing' },
      { time: '10:45 AM', activity: 'Adventure Playground Slides & Cycling' },
      { time: '11:45 AM', activity: 'Story Theater & Creative Craft' },
    ],
  },
  {
    slug: 'lkg',
    name: 'LKG (Lower KG)',
    ageGroup: '4 – 5 Years',
    category: 'Kindergarten',
    accentBg: 'bg-sky-500',
    accentText: 'text-sky-700',
    badgeColor: 'bg-sky-50 text-sky-800 border-sky-200',
    schedule: 'Mon – Fri • 08:30 AM – 01:00 PM',
    batchSize: '20 Kids',
    teacher: 'Sarah Johnson',
    quarterlyFee: 16000,
    image: '/images/playground-kids.jpg',
    summary: 'Interactive reading readiness, hands-on math beads, teamwork games, and beginner coding toys.',
    curriculum: ['Early Word Building & Reading', 'Addition & Pattern Lab', 'Curious Science Experiments', 'Junior Football & Splash Play'],
    dailyRoutine: [
      { time: '08:30 AM', activity: 'Assembly, Yoga & Reading Circle' },
      { time: '09:30 AM', activity: 'Interactive Smartboard Math Games' },
      { time: '11:00 AM', activity: 'Outdoor Turf Play & Sand Pit Exploration' },
      { time: '12:15 PM', activity: 'Art, Music & Show-and-Tell' },
    ],
  },
  {
    slug: 'ukg',
    name: 'UKG (Upper KG)',
    ageGroup: '5 – 6 Years',
    category: 'Kindergarten',
    accentBg: 'bg-amber-400',
    accentText: 'text-amber-700',
    badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
    schedule: 'Mon – Fri • 08:30 AM – 01:30 PM',
    batchSize: '22 Kids',
    teacher: 'Emma Wilson',
    quarterlyFee: 16800,
    image: '/images/hero-kids.jpg',
    summary: 'Confident primary-school readiness combining fluent reading, logic puzzles, robotics blocks & sports.',
    curriculum: ['Fluent Sentence Reading & Writing', 'Mental Math & Geometry Shapes', 'Intro to Block Robotics', 'Public Speaking & Drama'],
    dailyRoutine: [
      { time: '08:30 AM', activity: 'Morning Reading & Vocabulary Lab' },
      { time: '10:00 AM', activity: 'Hands-on STEM Blocks & Logic' },
      { time: '11:30 AM', activity: 'Multi-Sport Turf & Obstacle Course' },
      { time: '12:45 PM', activity: 'Music Ensemble & Reflection' },
    ],
  },
  {
    slug: 'primary-stem',
    name: 'Primary Academy (Grades 1–5)',
    ageGroup: '6 – 10 Years',
    category: 'Primary',
    accentBg: 'bg-teal-600',
    accentText: 'text-teal-700',
    badgeColor: 'bg-teal-50 text-teal-800 border-teal-200',
    schedule: 'Mon – Sat • 08:15 AM – 02:30 PM',
    batchSize: '26 Students',
    teacher: 'Ms. Kavita Iyer',
    quarterlyFee: 18500,
    image: '/images/campus-building.jpg',
    summary: 'Concept-first CBSE/IB inquiry curriculum with smartboards, library reading hours, and sports coaching.',
    curriculum: ['English Literature & Languages', 'Singapore Math & Science Labs', 'Scratch Coding & Maker Lab', 'Cricket, Football & Swimming'],
    dailyRoutine: [
      { time: '08:15 AM', activity: 'Biometric Check-In & Morning Assembly' },
      { time: '08:45 AM', activity: 'Core Academics (Math, Science, Languages)' },
      { time: '12:15 PM', activity: 'STEM Discovery Lab & Library Reading' },
      { time: '01:30 PM', activity: 'Sports Arena & Club Hour' },
    ],
  },
  {
    slug: 'middle-high-stem',
    name: 'Middle & Senior STEM (Grades 6–12)',
    ageGroup: '11 – 17 Years',
    category: 'STEM & Senior',
    accentBg: 'bg-indigo-600',
    accentText: 'text-indigo-700',
    badgeColor: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    schedule: 'Mon – Sat • 08:00 AM – 03:00 PM',
    batchSize: '28 Students',
    teacher: 'Prof. Rohan Verma',
    quarterlyFee: 22500,
    image: '/images/teachers-class.jpg',
    summary: 'AI & Python engineering labs, Olympiad mentoring, LMS online exams, and varsity athletics.',
    curriculum: ['Python, Java & AI Foundations', 'Physics, Chemistry & Bio Labs', 'Board & Olympiad Preparation', 'Leadership & Entrepreneurship'],
    dailyRoutine: [
      { time: '08:00 AM', activity: 'ZKTeco Smart Gate Entry & Homeroom' },
      { time: '08:30 AM', activity: 'STEM & Humanities Block Sessions' },
      { time: '01:00 PM', activity: 'Robotics Lab & LMS Assignments' },
      { time: '02:15 PM', activity: 'Varsity Sports & Innovation Clubs' },
    ],
  },
];

export const TEACHERS_LIST: TeacherProfile[] = [
  {
    id: 'sarah-johnson',
    name: 'Sarah Johnson',
    role: 'Play Group & LKG Lead Educator',
    department: 'Kindergarten',
    experience: '9 Years Experience',
    qualification: 'M.Ed Early Childhood, AMI Montessori Certified',
    bio: 'Specializes in gentle preschool transition, phonetic storytelling, and sensory playground learning.',
    officeHours: 'Tue & Thu • 01:30 PM – 02:30 PM',
    avatarColor: 'bg-rose-500',
  },
  {
    id: 'emma-wilson',
    name: 'Emma Wilson',
    role: 'Nursery & UKG Coordinator',
    department: 'Kindergarten',
    experience: '8 Years Experience',
    qualification: 'B.Ed Child Psychology & Early Literacy',
    bio: 'Designs playful math-bead workshops and creative art studios that build confidence before Grade 1.',
    officeHours: 'Mon & Wed • 01:30 PM – 02:30 PM',
    avatarColor: 'bg-amber-500',
  },
  {
    id: 'rohan-verma',
    name: 'Prof. Rohan Verma',
    role: 'HOD Computer Science & Robotics',
    department: 'STEM',
    experience: '12 Years Experience',
    qualification: 'M.Tech Computer Science, AI & Robotics Mentor',
    bio: 'Leads Python, Java, Arduino robotics teams and manages interactive LMS online coding tracks.',
    officeHours: 'Fri • 02:30 PM – 03:30 PM',
    avatarColor: 'bg-teal-600',
  },
  {
    id: 'meera-deshmukh',
    name: 'Dr. Meera Deshmukh',
    role: 'Principal & Academic Director',
    department: 'STEM',
    experience: '18 Years Experience',
    qualification: 'Ph.D Education Leadership, Physics',
    bio: 'Champions joyful, stress-free K-12 innovation combining strong academics, safe campuses & transparent parent partnerships.',
    officeHours: 'Mon – Fri • 10:00 AM – 11:30 AM',
    avatarColor: 'bg-indigo-600',
  },
  {
    id: 'kavita-iyer',
    name: 'Ms. Kavita Iyer',
    role: 'Primary Curriculum & Literature Head',
    department: 'Kindergarten',
    experience: '11 Years Experience',
    qualification: 'M.A. English Literature, B.Ed',
    bio: 'Mentors young writers, hosts annual storytelling carnivals, and coordinates library reading clubs.',
    officeHours: 'Wed • 02:00 PM – 03:00 PM',
    avatarColor: 'bg-sky-600',
  },
  {
    id: 'vikram-rao',
    name: 'Coach Vikram Rao',
    role: 'Sports Arena & Playground Safety Director',
    department: 'Arts & Sports',
    experience: '10 Years Experience',
    qualification: 'M.P.Ed Sports Science, Certified Lifeguard',
    bio: 'Oversees FIFA turf athletics, cushioned kids play parks, swimming bay, and annual sports meets.',
    officeHours: 'Sat • 11:00 AM – 12:30 PM',
    avatarColor: 'bg-emerald-600',
  },
];

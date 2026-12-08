import type { RowDataPacket } from 'mysql2/promise';
import { execResult, queryRows } from './pool.js';
import { ensureWebsitesSchema } from './schema_websites.js';

interface IdRow extends RowDataPacket {
  id: number;
}

interface WebsitePageSeed {
  slug: string;
  title: string;
  navLabel: string;
  showInHeader: boolean;
  showInFooter: boolean;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  sections: WebsiteSectionSeed[];
}

interface WebsiteSectionSeed {
  sectionKey: string;
  sectionType: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  layoutVariant?: string;
  backgroundStyle?: string;
  content?: Record<string, unknown>;
  cards: WebsiteCardSeed[];
}

interface WebsiteCardSeed {
  cardKey: string;
  title: string;
  subtitle?: string;
  description?: string;
  badgeText?: string;
  statValue?: string;
  statLabel?: string;
  imageUrl?: string;
  iconName?: string;
  accentColor?: string;
  linkLabel?: string;
  linkHref?: string;
  meta?: Record<string, unknown>;
}

interface WebsiteSeedSpec {
  schoolCode: string;
  slug: string;
  name: string;
  templateKey: 'edukids' | 'discovery-house' | 'little-minds' | 'kiden';
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  isPrimaryForSchool: boolean;
  customDomain: string;
  seoTitle: string;
  seoDescription: string;
  header: Record<string, unknown>;
  footer: Record<string, unknown>;
  pages: WebsitePageSeed[];
}

const WEBSITES_SEED: WebsiteSeedSpec[] = [
  {
    schoolCode: 'HORIZON',
    slug: 'edukids',
    name: 'Edukids. Academy',
    templateKey: 'edukids',
    tagline: 'Better Future For Your Kids — Experiential Learning & Gifted Programs',
    primaryColor: '#116849',
    secondaryColor: '#142F25',
    accentColor: '#FF7143',
    backgroundColor: '#FFFFFF',
    isPrimaryForSchool: true,
    customDomain: 'edukids.multischoolerp.local',
    seoTitle: 'Edukids. Academy | Better Future For Your Kids',
    seoDescription: 'Real-life experiments, workshops, field experiences, live quiz games, and smart campus ERP portal.',
    header: {
      logoText: 'Edukids.',
      logoSubtext: 'Experiential Campus',
      logoBadgeColor: '#116849',
      announcementText: '2026–27 Gifted Admissions Open • Live Bus GPS & Parent Portal Connected',
      ctaLabel: 'Get Started →',
      ctaHref: '/sites/edukids/admissions',
      secondaryCtaLabel: 'Parent App',
      secondaryCtaHref: '/app/kids-portal',
      showLoginButton: true,
      menuItems: [
        { id: 'm1', label: 'About Us', slug: 'about', href: '/sites/edukids/about', visible: true, sortOrder: 1 },
        { id: 'm2', label: 'Programs', slug: 'programs', href: '/sites/edukids/programs', visible: true, sortOrder: 2 },
        { id: 'm3', label: 'Pricing', slug: 'pricing', href: '/sites/edukids/pricing', visible: true, sortOrder: 3 },
        { id: 'm4', label: 'Instructor', slug: 'instructor', href: '/sites/edukids/instructor', visible: true, sortOrder: 4 },
        { id: 'm5', label: 'Blog', slug: 'blog', href: '/sites/edukids/blog', visible: true, sortOrder: 5 },
        { id: 'm6', label: 'Admissions', slug: 'admissions', href: '/sites/edukids/admissions', visible: true, sortOrder: 6 },
        { id: 'm7', label: 'Contact', slug: 'contact', href: '/sites/edukids/contact', visible: true, sortOrder: 7 },
      ],
    },
    footer: {
      brandWordmark: 'Edukids.',
      tagline: 'Let the child be the director, and the actor in his own play.',
      ctaBannerTitle: 'Better Future for Your Kids',
      ctaBannerSubtitle: 'Get our free E-book & Gifted Curriculum Prospectus',
      ctaBannerBtnLabel: 'Apply for Admission →',
      ctaBannerBtnHref: '/sites/edukids/admissions',
      newsletterEnabled: true,
      newsletterTitle: 'Get our free E-book',
      newsletterPlaceholder: 'Your E-mail',
      contactAddress: 'Plot 14, Knowledge Park Phase II, Pune 411057',
      contactPhone: '+91-98200-11223',
      contactEmail: 'admissions@horizonacademy.edu',
      copyrightText: '© 2026 Edukids. Academy • Managed via Multi-School ERP CMS',
      columns: [
        {
          id: 'fc1',
          title: 'Learning Tracks',
          links: [
            { label: 'Creative Thinking', href: '/sites/edukids/programs' },
            { label: 'Career Planning', href: '/sites/edukids/programs' },
            { label: 'Public Speaking', href: '/sites/edukids/programs' },
            { label: 'Tuition Plans', href: '/sites/edukids/pricing' },
          ],
        },
        {
          id: 'fc2',
          title: 'Campus & People',
          links: [
            { label: 'About Edukids.', href: '/sites/edukids/about' },
            { label: 'Faculty & Mentors', href: '/sites/edukids/instructor' },
            { label: 'Campus Blog', href: '/sites/edukids/blog' },
            { label: 'Contact Office', href: '/sites/edukids/contact' },
          ],
        },
        {
          id: 'fc3',
          title: 'Connected ERP',
          links: [
            { label: 'Parent & Kids Portal', href: '/app/kids-portal' },
            { label: 'Online Admissions', href: '/sites/edukids/admissions' },
            { label: 'ERP Admin Login', href: '/login' },
            { label: 'All School Websites', href: '/websites' },
          ],
        },
      ],
    },
    pages: [
      {
        slug: 'home',
        title: 'Edukids. Home',
        navLabel: 'Home',
        showInHeader: false,
        showInFooter: false,
        heroBadge: 'Real-Life Experiments & Field Experiences',
        heroTitle: 'Better Future For Your Kids',
        heroSubtitle: 'Let the child be the director, and the actor in his own play. We pair lectures with real-life workshops and project studios.',
        sections: [
          {
            sectionKey: 'hero',
            sectionType: 'hero',
            title: 'Better Future For Your Kids',
            subtitle: 'Let the child be the director, and the actor in his own play',
            badgeText: 'Experiential K-8 Academy',
            ctaLabel: 'Get Started',
            ctaHref: '/sites/edukids/admissions',
            secondaryCtaLabel: 'Open Parent App',
            secondaryCtaHref: '/app/kids-portal',
            content: {
              storyCopy: "We just don't give our students only lecture but real life experiment, workshops and field experience throughout the journey!",
              leftImage: '/images/edukids-students.jpg',
              rightImage: '/images/hero-kids.jpg',
            },
            cards: [
              {
                cardKey: 'stat_students',
                title: '7.5k+',
                subtitle: 'Total active students taking gifted courses',
                statValue: '7.5k+',
                statLabel: 'Active Students',
                iconName: 'Users',
                accentColor: '#116849',
              },
              {
                cardKey: 'stat_fields',
                title: '50+',
                subtitle: 'Available field programs and increasing',
                statValue: '50+',
                statLabel: 'Available Fields',
                iconName: 'Zap',
                accentColor: '#FF7143',
              },
            ],
          },
          {
            sectionKey: 'programs_bento',
            sectionType: 'programs_bento',
            title: 'Programs',
            subtitle: 'Our programs are designed to develop your children.',
            ctaLabel: 'Explore All Programs',
            ctaHref: '/sites/edukids/programs',
            backgroundStyle: 'plum',
            cards: [
              {
                cardKey: 'prog_creative',
                title: 'Creative Thinking',
                subtitle: 'Design Lab & Robotics',
                description: 'Hands-on makerspace studios encouraging curiosity, invention, and visual storytelling.',
                iconName: 'Sparkles',
                accentColor: '#FF7143',
                linkLabel: 'Learn more +',
                linkHref: '/sites/edukids/programs',
              },
              {
                cardKey: 'prog_career',
                title: 'Career Planning',
                subtitle: 'Guided STEM & Arts Tracks',
                description: 'Early aptitude mentoring pairing young learners with real scientists, artists, and engineers.',
                iconName: 'Briefcase',
                accentColor: '#116849',
                linkLabel: 'Learn more +',
                linkHref: '/sites/edukids/programs',
              },
              {
                cardKey: 'prog_speaking',
                title: 'Public Speaking',
                subtitle: 'Debate & Leadership Club',
                description: 'Build calm stage confidence, expressive presentation skills, and collaborative listening.',
                iconName: 'Megaphone',
                accentColor: '#10B981',
                linkLabel: 'Learn more +',
                linkHref: '/sites/edukids/programs',
              },
            ],
          },
          {
            sectionKey: 'resources_shelf',
            sectionType: 'resources_shelf',
            title: 'Our Resources',
            subtitle: 'We develop their confidence to make them sharper',
            cards: [
              {
                cardKey: 'book_1',
                title: 'Creative Makers Club',
                subtitle: 'Illustrated STEAM Series',
                badgeText: 'Ages 6–9',
                accentColor: '#22C55E',
                imageUrl: '/images/hero-kids.jpg',
                linkLabel: 'Read Summary',
                linkHref: '/sites/edukids/blog',
              },
              {
                cardKey: 'book_2',
                title: 'Wings of Curiosity',
                subtitle: 'Nature & Discovery Field Guide',
                badgeText: 'Ages 7–11',
                accentColor: '#0EA5E9',
                imageUrl: '/images/playground-kids.jpg',
                linkLabel: 'Read Summary',
                linkHref: '/sites/edukids/blog',
              },
              {
                cardKey: 'book_3',
                title: 'Young Inventors Journal',
                subtitle: 'Experiments & Quizzes',
                badgeText: 'Ages 8–12',
                accentColor: '#116849',
                imageUrl: '/images/edukids-students.jpg',
                linkLabel: 'Read Summary',
                linkHref: '/sites/edukids/blog',
              },
              {
                cardKey: 'book_4',
                title: 'World Explorers Atlas',
                subtitle: 'Culture & Geography Kit',
                badgeText: 'Ages 6–10',
                accentColor: '#FF7143',
                imageUrl: '/images/teachers-class.jpg',
                linkLabel: 'Read Summary',
                linkHref: '/sites/edukids/blog',
              },
            ],
          },
          {
            sectionKey: 'benefits_split',
            sectionType: 'benefits_split',
            title: 'Traditional In-person classroom encouraged students to',
            subtitle: 'Guided physical mentorship combined with smart interactive LMS & parent feedback loops.',
            content: {
              image: '/images/edukids-students.jpg',
            },
            cards: [
              { cardKey: 'ben_1', title: 'Focus for long periods of time', description: 'Structured multi-sensory project blocks build deep attention habits.', iconName: 'CheckCircle2', accentColor: '#FF7143' },
              { cardKey: 'ben_2', title: 'Engage with their peers', description: 'Team problem-solving challenges develop empathy and leadership.', iconName: 'Users', accentColor: '#FF7143' },
              { cardKey: 'ben_3', title: 'Understanding of complicated concepts', description: 'Tactile labs turn abstract math and science into lived intuition.', iconName: 'Lightbulb', accentColor: '#FF7143' },
            ],
          },
          {
            sectionKey: 'quiz_promo',
            sectionType: 'promo_banner',
            title: 'Children will be tested with online quiz games',
            subtitle: 'Children showcase knowledge skills via trivia games, interactive LMS challenges, and weekly mastery badges like never before.',
            ctaLabel: 'Open LMS Challenges →',
            ctaHref: '/app/lms',
            content: { image: '/images/teachers-class.jpg' },
            cards: [],
          },
          {
            sectionKey: 'superstars',
            sectionType: 'superstars_grid',
            title: "Our October's Superstar",
            subtitle: 'Celebrating young directors leading experiments, stage debates, and robotics showcases.',
            ctaLabel: 'See All →',
            ctaHref: '/sites/edukids/instructor',
            cards: [
              { cardKey: 'star_1', title: 'Jaydn Niles', subtitle: 'Age 5 years • Grade K-2 • Junior Robotics Lead', badgeText: 'Top Innovator', imageUrl: '/images/hero-kids.jpg', accentColor: '#116849' },
              { cardKey: 'star_2', title: 'Lisa Ava', subtitle: 'Age 6 years • Grade 1 • Environmental Storyteller', badgeText: 'Eco Star', imageUrl: '/images/edukids-students.jpg', accentColor: '#FF7143' },
              { cardKey: 'star_3', title: 'Sophia Mia', subtitle: 'Age 8 years • Grade 3 • Young Debate Captain', badgeText: 'Speaker Award', imageUrl: '/images/playground-kids.jpg', accentColor: '#FBBF24' },
            ],
          },
          {
            sectionKey: 'integrations',
            sectionType: 'highlight_cards',
            title: 'Connected Campus Ecosystem',
            subtitle: 'Unified online classes, live GPS tracking, biometric safety alerts, and parent-school leave letters.',
            cards: [
              {
                cardKey: 'hi_1',
                title: 'We integrate with your favorite school software',
                description: 'Zoom live classrooms, ZKTeco biometric turnstiles, automated SMS/SMTP alerts, and UPI fee gateway.',
                linkLabel: 'Explore Supports >',
                linkHref: '/sites/edukids/about',
                accentColor: '#116849',
              },
              {
                cardKey: 'hi_2',
                title: 'How we built our connected hybrid campus network',
                description: 'Real-time student portfolios, parent leave requests, and route telemetry visible from one unified portal.',
                linkLabel: 'Read story >',
                linkHref: '/sites/edukids/blog',
                accentColor: '#FF7143',
              },
            ],
          },
        ],
      },
      {
        slug: 'about',
        title: 'About Edukids. Academy',
        navLabel: 'About Us',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Our Philosophy',
        heroTitle: 'Learning Driven by Curiosity & Real-World Craft',
        heroSubtitle: 'Founded on the belief that every child flourishes when trusted as an active explorer inside safe, joyful studios.',
        sections: [
          {
            sectionKey: 'about_pillars',
            sectionType: 'pillars_strip',
            title: 'What Makes Edukids. Different',
            subtitle: 'Small studio cohorts, real laboratory gear, and full parent transparency.',
            cards: [
              { cardKey: 'ab1', title: 'Studio-First Learning', description: 'Every subject integrates maker workshops and weekly peer demos.', iconName: 'Sparkles', accentColor: '#116849' },
              { cardKey: 'ab2', title: 'Parent App Sync', description: 'Submit leave requests, track school bus GPS live, and read daily progress notes.', iconName: 'Bus', accentColor: '#FF7143' },
              { cardKey: 'ab3', title: 'Verified Educators', description: 'Specialist mentors in STEM, performing arts, and child wellness.', iconName: 'Award', accentColor: '#10B981' },
            ],
          },
        ],
      },
      {
        slug: 'programs',
        title: 'Gifted Programs',
        navLabel: 'Programs',
        showInHeader: true,
        showInFooter: true,
        heroBadge: '50+ Interactive Fields',
        heroTitle: 'Experiential Tracks From Early Years to Grade 8',
        heroSubtitle: 'Modular tracks blending foundational academics with creative studios, robotics, and public communication.',
        sections: [
          {
            sectionKey: 'prog_catalog',
            sectionType: 'programs_bento',
            title: 'Core & Gifted Tracks',
            subtitle: 'Select a track to preview weekly projects and mentor ratios.',
            backgroundStyle: 'plum',
            cards: [
              { cardKey: 'pcat1', title: 'Creative Thinking & Design', subtitle: 'Ages 5–12 • 4 hrs/week', description: 'Prototyping, storytelling, watercolor studios, and collaborative design sprints.', iconName: 'Sparkles', accentColor: '#FF7143' },
              { cardKey: 'pcat2', title: 'Young STEM & Career Lab', subtitle: 'Ages 7–14 • 5 hrs/week', description: 'Micro-electronics, coding puzzles, earth ecology, and career mentorship.', iconName: 'Briefcase', accentColor: '#116849' },
              { cardKey: 'pcat3', title: 'Public Speaking & Debate', subtitle: 'Ages 6–14 • 3 hrs/week', description: 'Parliamentary mini-debates, podcasting studio, and expressive theatre.', iconName: 'Megaphone', accentColor: '#FBBF24' },
            ],
          },
        ],
      },
      {
        slug: 'pricing',
        title: 'Tuition & Fee Plans',
        navLabel: 'Pricing',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Transparent Annual & Term Plans',
        heroTitle: 'Flexible Tuition With Integrated Bus GPS & Lab Kits',
        heroSubtitle: 'All plans include Parent & Student App access, online UPI payments, and LMS resource libraries.',
        sections: [
          {
            sectionKey: 'pricing_tiers',
            sectionType: 'highlight_cards',
            title: 'Annual Academic Packages',
            subtitle: 'Zero hidden workshop charges.',
            cards: [
              { cardKey: 'pr1', title: 'Foundation Studio Plan', subtitle: 'Nursery – Grade 2', statValue: '₹6,500 / mo', description: 'Includes Montessori kit, online quiz games, daily attendance SMS & Parent App.', linkLabel: 'Enroll Now', linkHref: '/sites/edukids/admissions', accentColor: '#116849' },
              { cardKey: 'pr2', title: 'Explorer Gifted Plan', subtitle: 'Grades 3 – 8', statValue: '₹8,200 / mo', description: 'Includes Robotics & STEM field trips, LMS assessments, library & debate club.', linkLabel: 'Enroll Now', linkHref: '/sites/edukids/admissions', accentColor: '#FF7143' },
            ],
          },
        ],
      },
      {
        slug: 'instructor',
        title: 'Instructors & Superstars',
        navLabel: 'Instructor',
        showInHeader: true,
        showInFooter: true,
        heroBadge: '121+ Educators & Mentors',
        heroTitle: 'Meet Our Mentors & Monthly Superstars',
        heroSubtitle: 'Experienced guides nurturing joyful inquiry across science, language, and arts.',
        sections: [
          {
            sectionKey: 'instructors_grid',
            sectionType: 'superstars_grid',
            title: 'Lead Studio Instructors',
            subtitle: 'Dedicated subject specialists mentoring small cohorts.',
            cards: [
              { cardKey: 'ins1', title: 'Dr. Anjali Rao', subtitle: 'Lead STEM & Discovery Coach • 12 yrs exp', imageUrl: '/images/teachers-class.jpg', badgeText: 'STEM Lead' },
              { cardKey: 'ins2', title: 'Prof. Rohan Verma', subtitle: 'Robotics & Coding Mentor • 9 yrs exp', imageUrl: '/images/campus-building.jpg', badgeText: 'Tech Studio' },
              { cardKey: 'ins3', title: 'Clara Fernandes', subtitle: 'Drama & Public Speaking • 10 yrs exp', imageUrl: '/images/edukids-students.jpg', badgeText: 'Communication' },
            ],
          },
        ],
      },
      {
        slug: 'blog',
        title: 'Campus Stories & E-Books',
        navLabel: 'Blog',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Parent & Student Journal',
        heroTitle: 'Workshops, Field Trips & Learning Guides',
        heroSubtitle: 'Stories from our classrooms, hands-on experiment notes, and curated reading lists.',
        sections: [
          {
            sectionKey: 'blog_list',
            sectionType: 'resources_shelf',
            title: 'Latest Journal Dispatches',
            subtitle: 'Written by educators and student clubs.',
            cards: [
              { cardKey: 'bl1', title: 'Why Hands-On Solar Labs Stick Better Than Memorizing Diagrams', badgeText: 'STEM Field Note', imageUrl: '/images/edukids-students.jpg', linkLabel: 'Apply Now', linkHref: '/sites/edukids/admissions' },
              { cardKey: 'bl2', title: 'Inside Our Friday Public Speaking & Podcast Workshop', badgeText: 'Confidence Lab', imageUrl: '/images/teachers-class.jpg', linkLabel: 'Explore Programs', linkHref: '/sites/edukids/programs' },
            ],
          },
        ],
      },
      {
        slug: 'admissions',
        title: 'Online Admissions',
        navLabel: 'Admissions',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Quick Online Application',
        heroTitle: 'Enroll Your Child at Edukids. Academy',
        heroSubtitle: 'Submit your inquiry online — records sync directly into our ERP Admissions pipeline.',
        sections: [
          {
            sectionKey: 'adm_form',
            sectionType: 'admissions_form',
            title: 'Student Admission Form',
            subtitle: 'Instant application reference number with automated admissions callback.',
            cards: [],
          },
        ],
      },
      {
        slug: 'contact',
        title: 'Contact & Visit Campus',
        navLabel: 'Contact',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'We Reply Within 1 Business Day',
        heroTitle: 'Schedule a Live Studio Tour',
        heroSubtitle: 'Questions about gifted programs, bus routes, or leave portal? Send a message directly to the school office.',
        sections: [
          {
            sectionKey: 'cnt_form',
            sectionType: 'contact_form',
            title: 'Message Admissions Desk',
            subtitle: 'Confirmed automatically over SMTP & logged to ERP Helpdesk.',
            cards: [],
          },
        ],
      },
    ],
  },
  {
    schoolCode: 'OAKRIDGE',
    slug: 'discovery-house',
    name: 'Discovery House Montessori',
    templateKey: 'discovery-house',
    tagline: 'Learn. Play. Grow. — Child-Led Montessori Prepared Environments',
    primaryColor: '#196541',
    secondaryColor: '#EA580C',
    accentColor: '#16A34A',
    backgroundColor: '#FCFCFE',
    isPrimaryForSchool: true,
    customDomain: 'discoveryhouse.multischoolerp.local',
    seoTitle: 'Discovery House Montessori | Learn. Play. Grow.',
    seoDescription: 'Nurturing Montessori school where curiosity leads and every child thrives.',
    header: {
      logoText: 'Discovery House',
      logoSubtext: 'MONTESSORI',
      logoBadgeColor: '#196541',
      announcementText: '',
      ctaLabel: 'Enroll Now →',
      ctaHref: '/sites/discovery-house/admissions',
      showLoginButton: true,
      menuItems: [
        { id: 'dh1', label: 'Home', slug: 'home', href: '/sites/discovery-house', visible: true, sortOrder: 1 },
        { id: 'dh2', label: 'About', slug: 'about', href: '/sites/discovery-house/about', visible: true, sortOrder: 2 },
        { id: 'dh3', label: 'Programs', slug: 'programs', href: '/sites/discovery-house/programs', visible: true, sortOrder: 3 },
        { id: 'dh4', label: 'Admissions', slug: 'admissions', href: '/sites/discovery-house/admissions', visible: true, sortOrder: 4 },
        { id: 'dh5', label: 'Gallery', slug: 'gallery', href: '/sites/discovery-house/gallery', visible: true, sortOrder: 5 },
        { id: 'dh6', label: 'Contact', slug: 'contact', href: '/sites/discovery-house/contact', visible: true, sortOrder: 6 },
      ],
    },
    footer: {
      brandWordmark: 'Discovery House Montessori',
      tagline: 'Montessori-based curriculum, caring qualified teachers, and a safe stimulating environment.',
      ctaBannerTitle: 'Bright Future Starts Here!',
      ctaBannerSubtitle: 'Book a morning observation walk inside our prepared Montessori classrooms.',
      ctaBannerBtnLabel: 'Enroll Now →',
      ctaBannerBtnHref: '/sites/discovery-house/admissions',
      newsletterEnabled: false,
      contactAddress: '28 Banyan Lane, Whitefield, Bengaluru 560066',
      contactPhone: '+91-80-4120-9000',
      contactEmail: 'hello@discoveryhouse.edu',
      copyrightText: '© 2026 Discovery House Montessori • Oakridge Campus Network',
      columns: [
        {
          id: 'dhf1',
          title: 'Montessori House',
          links: [
            { label: 'Home', href: '/sites/discovery-house' },
            { label: 'About Philosophy', href: '/sites/discovery-house/about' },
            { label: 'Programs', href: '/sites/discovery-house/programs' },
          ],
        },
        {
          id: 'dhf2',
          title: 'Families',
          links: [
            { label: 'Admissions', href: '/sites/discovery-house/admissions' },
            { label: 'Campus Gallery', href: '/sites/discovery-house/gallery' },
            { label: 'Contact Desk', href: '/sites/discovery-house/contact' },
          ],
        },
      ],
    },
    pages: [
      {
        slug: 'home',
        title: 'Discovery House Montessori',
        navLabel: 'Home',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Bright Future Starts Here!',
        heroTitle: 'Learn. Play. Grow.',
        heroSubtitle: 'A nurturing Montessori school where curiosity leads and every child thrives.',
        sections: [
          {
            sectionKey: 'hero',
            sectionType: 'hero',
            title: 'Learn. Play. Grow.',
            subtitle: 'A nurturing Montessori school where curiosity leads and every child thrives.',
            badgeText: 'Bright Future Starts Here!',
            ctaLabel: 'Discover Our School →',
            ctaHref: '/sites/discovery-house/about',
            secondaryCtaLabel: 'Watch Our Story',
            secondaryCtaHref: '/sites/discovery-house/gallery',
            content: {
              heroImage: '/images/montessori-classroom.jpg',
              bullets: ['Montessori-based curriculum', 'Caring and qualified teachers', 'Safe and stimulating environment'],
            },
            cards: [],
          },
          {
            sectionKey: 'pillars',
            sectionType: 'pillars_strip',
            title: 'Four Pillars of Discovery House',
            subtitle: 'Child-paced environments designed to nurture focus, independence, and kindness.',
            cards: [
              { cardKey: 'dh_p1', title: 'Montessori-Based Learning', description: 'Hands-on, child-centered tactile materials.', iconName: 'GraduationCap', accentColor: '#F59E0B' },
              { cardKey: 'dh_p2', title: 'Safe & Supportive Environment', description: 'A place to learn and belong safely.', iconName: 'ShieldCheck', accentColor: '#16A34A' },
              { cardKey: 'dh_p3', title: 'Creative Development', description: 'Build confidence through play and expression.', iconName: 'Users', accentColor: '#EA580C' },
              { cardKey: 'dh_p4', title: 'Holistic Growth', description: 'Academics, social and emotional balance.', iconName: 'Star', accentColor: '#196541' },
            ],
          },
          {
            sectionKey: 'programs_preview',
            sectionType: 'milestones_grid',
            title: 'Prepared Mixed-Age Classrooms',
            subtitle: 'Every room features natural wooden shelving, practical life stations, and outdoor garden access.',
            ctaLabel: 'View All Programs',
            ctaHref: '/sites/discovery-house/programs',
            cards: [
              { cardKey: 'dh_m1', title: 'Nido & Toddler House', badgeText: '18 – 36 Months', description: 'Sensory movement, Grace & Courtesy, and peaceful language discovery.', imageUrl: '/images/playground-kids.jpg', accentColor: '#16A34A' },
              { cardKey: 'dh_m2', title: 'Children’s House', badgeText: '3 – 6 Years', description: 'Tactile numeracy beads, phonetic sandpaper letters, botany, and culture.', imageUrl: '/images/montessori-classroom.jpg', accentColor: '#FF5A1F' },
              { cardKey: 'dh_m3', title: 'Lower Elementary', badgeText: '6 – 9 Years', description: 'Cosmic education, independent research journals, and collaborative stewardship.', imageUrl: '/images/teachers-class.jpg', accentColor: '#196541' },
            ],
          },
        ],
      },
      {
        slug: 'about',
        title: 'About Discovery House',
        navLabel: 'About',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'AMI-Aligned Montessori',
        heroTitle: 'Follow the Child in a Prepared World',
        heroSubtitle: 'Our classrooms replace rigid rows with warm natural light, low shelves, and respectful guidance.',
        sections: [
          {
            sectionKey: 'about_cards',
            sectionType: 'pillars_strip',
            title: 'Our Guiding Values',
            subtitle: 'Every child develops autonomy alongside joyful community responsibility.',
            cards: [
              { cardKey: 'dh_a1', title: 'Uninterrupted Work Cycles', description: 'Daily 3-hour focus blocks let children finish meaningful tasks without rushing.', iconName: 'Clock', accentColor: '#196541' },
              { cardKey: 'dh_a2', title: 'Live ERP Parent Bridge', description: 'Digital portfolios, online leave notes & biometric check-in notifications.', iconName: 'HeartHandshake', accentColor: '#16A34A' },
            ],
          },
        ],
      },
      {
        slug: 'programs',
        title: 'Montessori Programs',
        navLabel: 'Programs',
        showInHeader: true,
        showInFooter: true,
        heroBadge: '18 Months – 9 Years',
        heroTitle: 'Age-Prepared Montessori Tracks',
        heroSubtitle: 'Tailored spaces built to the exact physical and emotional proportion of each plane of development.',
        sections: [
          {
            sectionKey: 'prog_list',
            sectionType: 'milestones_grid',
            title: 'Environments & Curriculum Areas',
            subtitle: 'Practical Life • Sensorial • Language • Mathematics • Cultural Studies',
            cards: [
              { cardKey: 'dh_pr1', title: 'Toddler Community', badgeText: '18–36m', description: 'Independence in dressing, pouring, rhythm circles, and outdoor sensory play.', imageUrl: '/images/hero-kids.jpg', accentColor: '#EA580C' },
              { cardKey: 'dh_pr2', title: 'Primary Casa', badgeText: '3–6 yrs', description: 'Concrete math bead frames, bilingual reading corners, and geography puzzle maps.', imageUrl: '/images/montessori-classroom.jpg', accentColor: '#196541' },
            ],
          },
        ],
      },
      {
        slug: 'admissions',
        title: 'Admissions',
        navLabel: 'Admissions',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Open Enrollment',
        heroTitle: 'Begin Your Child’s Montessori Journey',
        heroSubtitle: 'Submit your family inquiry online and schedule a guided classroom observation morning.',
        sections: [
          {
            sectionKey: 'adm_form',
            sectionType: 'admissions_form',
            title: 'Montessori Application Form',
            subtitle: 'Processed directly inside Oakridge Campus ERP.',
            cards: [],
          },
        ],
      },
      {
        slug: 'gallery',
        title: 'Campus Gallery',
        navLabel: 'Gallery',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Prepared Spaces',
        heroTitle: 'Inside Discovery House Classrooms & Gardens',
        heroSubtitle: 'Sunlight, natural timber furniture, botanical corners, and collaborative discovery.',
        sections: [
          {
            sectionKey: 'gal_grid',
            sectionType: 'gallery_collage',
            title: 'Life at Discovery House',
            subtitle: 'Snapshots from daily morning work cycles and outdoor play.',
            cards: [
              { cardKey: 'dg1', title: 'Sunlit Wooden Classroom', imageUrl: '/images/montessori-classroom.jpg', badgeText: 'Children’s House' },
              { cardKey: 'dg2', title: 'Outdoor Garden Trail', imageUrl: '/images/playground-kids.jpg', badgeText: 'Nature Play' },
              { cardKey: 'dg3', title: 'Guided Small Group Circle', imageUrl: '/images/teachers-class.jpg', badgeText: 'Mentorship' },
            ],
          },
        ],
      },
      {
        slug: 'contact',
        title: 'Contact Us',
        navLabel: 'Contact',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Campus Visits',
        heroTitle: 'Connect With Discovery House',
        heroSubtitle: 'Reach our Montessori coordinator for tours, bus stops, and fee schedules.',
        sections: [
          {
            sectionKey: 'cnt_form',
            sectionType: 'contact_form',
            title: 'Send an Inquiry',
            subtitle: 'Saved live in MariaDB & emailed via SMTP.',
            cards: [],
          },
        ],
      },
    ],
  },
  {
    schoolCode: 'LITTLEMINDS',
    slug: 'little-minds',
    name: 'Little Minds Early Learning',
    templateKey: 'little-minds',
    tagline: 'Where Little Minds Dream Big and Grow Brighter.',
    primaryColor: '#0D5C46',
    secondaryColor: '#103E32',
    accentColor: '#FF5E3A',
    backgroundColor: '#FFF8E6',
    isPrimaryForSchool: true,
    customDomain: 'littleminds.multischoolerp.local',
    seoTitle: 'Little Minds | Where Little Minds Dream Big and Grow Brighter',
    seoDescription: 'Joyful play-based preschool, toddler and kindergarten preparation with safe spaces and parent trust.',
    header: {
      logoText: 'Little Minds',
      logoSubtext: 'EARLY LEARNING',
      logoBadgeColor: '#FF5E3A',
      announcementText: '',
      ctaLabel: 'Book a Visit →',
      ctaHref: '/sites/little-minds/contact',
      showLoginButton: true,
      menuItems: [
        { id: 'lm1', label: 'Our Story', slug: 'about', href: '/sites/little-minds/about', visible: true, sortOrder: 1 },
        { id: 'lm2', label: 'Programs', slug: 'programs', href: '/sites/little-minds/programs', visible: true, sortOrder: 2 },
        { id: 'lm3', label: 'Gallery', slug: 'gallery', href: '/sites/little-minds/gallery', visible: true, sortOrder: 3 },
        { id: 'lm4', label: 'Reviews', slug: 'reviews', href: '/sites/little-minds/reviews', visible: true, sortOrder: 4 },
        { id: 'lm5', label: 'Admissions', slug: 'admissions', href: '/sites/little-minds/admissions', visible: true, sortOrder: 5 },
        { id: 'lm6', label: 'Contact', slug: 'contact', href: '/sites/little-minds/contact', visible: true, sortOrder: 6 },
      ],
    },
    footer: {
      brandWordmark: 'Little Minds',
      tagline: 'Helping curious hearts build confidence, creativity, and joyful friendships every single day.',
      ctaBannerTitle: 'Give Them the Best Start.',
      ctaBannerSubtitle: 'Join hundreds of happy families at Little Minds Early Learning Campus.',
      ctaBannerBtnLabel: 'Book a Campus Tour →',
      ctaBannerBtnHref: '/sites/little-minds/admissions',
      newsletterEnabled: false,
      contactAddress: '104 Emerald Blossom Road, Indiranagar, Bengaluru 560038',
      contactPhone: '+91-80-4990-7788',
      contactEmail: 'care@littleminds.edu',
      copyrightText: '© 2026 Little Minds Early Learning • Multi-School ERP Connected',
      columns: [
        {
          id: 'lmf1',
          title: 'Little Minds',
          links: [
            { label: 'Our Story', href: '/sites/little-minds/about' },
            { label: 'Safety First', href: '/sites/little-minds/about' },
            { label: 'Parent Reviews', href: '/sites/little-minds/reviews' },
          ],
        },
        {
          id: 'lmf2',
          title: 'Programs',
          links: [
            { label: 'Toddler Nest', href: '/sites/little-minds/programs' },
            { label: 'Preschool Explorers', href: '/sites/little-minds/programs' },
            { label: 'Kindergarten Prep', href: '/sites/little-minds/programs' },
          ],
        },
        {
          id: 'lmf3',
          title: 'Connect & ERP',
          links: [
            { label: 'Admissions Form', href: '/sites/little-minds/admissions' },
            { label: 'Parent Leave & GPS', href: '/app/kids-portal' },
            { label: 'Contact Desk', href: '/sites/little-minds/contact' },
          ],
        },
      ],
    },
    pages: [
      {
        slug: 'home',
        title: 'Little Minds Home',
        navLabel: 'Home',
        showInHeader: false,
        showInFooter: false,
        heroBadge: 'Trusted Early Learning',
        heroTitle: 'Where Little Minds Dream Big and Grow Brighter.',
        heroSubtitle: 'Joyful, play-based discovery designed to spark lifelong curiosity, empathy, and creative expression.',
        sections: [
          {
            sectionKey: 'hero',
            sectionType: 'hero',
            title: 'Where Little Minds Dream Big and Grow Brighter.',
            subtitle: 'Nursery, Preschool & Kindergarten Prep built around joyful play, music, nature, and emotional security.',
            badgeText: 'Rated 4.9/5 by 400+ Parents',
            ctaLabel: 'Book a Visit →',
            ctaHref: '/sites/little-minds/admissions',
            secondaryCtaLabel: 'Explore Programs',
            secondaryCtaHref: '/sites/little-minds/programs',
            content: {
              centerImage: '/images/little-minds-kids.jpg',
              leftImage: '/images/edukids-students.jpg',
              rightImage: '/images/playground-kids.jpg',
            },
            cards: [],
          },
          {
            sectionKey: 'stats_strip',
            sectionType: 'stats_strip',
            title: 'By the Numbers',
            subtitle: 'Measured care and joyful learning metrics.',
            cards: [
              { cardKey: 'st1', title: '24+', statValue: '24+', statLabel: 'Years of Nurturing Excellence', accentColor: '#0D5C46' },
              { cardKey: 'st2', title: '121+', statValue: '121+', statLabel: 'Certified Early Childhood Educators', accentColor: '#FF5E3A' },
              { cardKey: 'st3', title: '4.9/5', statValue: '4.9/5', statLabel: 'Average Parent Happiness Score', accentColor: '#D97706' },
              { cardKey: 'st4', title: '100%', statValue: '100%', statLabel: 'GPS Tracked Buses & Biometric Check-in', accentColor: '#0D5C46' },
            ],
          },
          {
            sectionKey: 'joyful_play',
            sectionType: 'joyful_play',
            title: 'Learning Through Joyful Play.',
            subtitle: 'Children absorb language, numbers, and friendship fastest when their hands are painting, building, and questioning the world.',
            ctaLabel: 'See Programs →',
            ctaHref: '/sites/little-minds/programs',
            secondaryCtaLabel: 'Our Story',
            secondaryCtaHref: '/sites/little-minds/about',
            content: { image: '/images/teachers-class.jpg', miniImage: '/images/hero-kids.jpg' },
            cards: [
              { cardKey: 'jp1', title: 'Curious Discovery', description: 'Guided sensory corners inspire natural questioning and joyful experimentation.', iconName: 'Sparkles', accentColor: '#0D5C46' },
              { cardKey: 'jp2', title: 'Social Growth', description: 'Daily story circles and shared art tables foster warmth and teamwork.', iconName: 'HeartHandshake', accentColor: '#FF5E3A' },
            ],
          },
          {
            sectionKey: 'milestones',
            sectionType: 'milestones_grid',
            title: 'Tailored Learning for Every Milestone.',
            subtitle: 'Thoughtfully paced stages welcoming every personality.',
            cards: [
              { cardKey: 'ms1', title: 'Toddler', badgeText: '18m – 2.5 yrs', description: 'Gentle sensory motor skills, rhythm songs & warm transition from home.', imageUrl: '/images/hero-kids.jpg', accentColor: '#0D5C46' },
              { cardKey: 'ms2', title: 'Preschool', badgeText: '2.5 – 4 yrs', description: 'Curiosity labs, phonics play, counting beads & collaborative block cities.', imageUrl: '/images/little-minds-kids.jpg', accentColor: '#FF5E3A' },
              { cardKey: 'ms3', title: 'Kindergarten Prep', badgeText: '4 – 6 yrs', description: 'Early literacy confidence, math fluency & big-school emotional readiness.', imageUrl: '/images/edukids-students.jpg', accentColor: '#F59E0B' },
            ],
          },
          {
            sectionKey: 'safe_space',
            sectionType: 'safe_space',
            title: 'A Safe Space to Shine.',
            subtitle: 'Every family stays connected through live school bus GPS tracking, biometric gate alerts, and instant parent leave communication.',
            content: { centerImage: '/images/playground-kids.jpg' },
            cards: [
              { cardKey: 'ss1', title: 'Warm Classrooms', description: 'Child-safe timber furniture, rounded edges & abundant daylight.', iconName: 'Sun', accentColor: '#F59E0B' },
              { cardKey: 'ss2', title: 'Trusted Security', description: 'Biometric guardian pickup check-in & live ERP transport telemetry.', iconName: 'ShieldCheck', accentColor: '#0D5C46' },
              { cardKey: 'ss3', title: 'Small Ratios', description: 'Dedicated lead + co-educator nurturing every group of 8 children.', iconName: 'Users', accentColor: '#FF5E3A' },
            ],
          },
          {
            sectionKey: 'day_in_life',
            sectionType: 'gallery_collage',
            title: 'A Day in the Life.',
            subtitle: 'Morning music welcome, messy studio painting, garden seed watering & afternoon story circle.',
            cards: [
              { cardKey: 'dl1', title: 'Watercolor & Craft Studio', imageUrl: '/images/hero-kids.jpg', badgeText: '9:30 AM' },
              { cardKey: 'dl2', title: 'Interactive Learning Circle', imageUrl: '/images/little-minds-kids.jpg', badgeText: '10:30 AM' },
              { cardKey: 'dl3', title: 'Eco Garden Exploration', imageUrl: '/images/playground-kids.jpg', badgeText: '11:30 AM' },
              { cardKey: 'dl4', title: 'Storybook & Mentorship', imageUrl: '/images/teachers-class.jpg', badgeText: '1:00 PM' },
            ],
          },
          {
            sectionKey: 'testimonials',
            sectionType: 'testimonials_grid',
            title: 'Loved by Kids. Trusted by Parents.',
            subtitle: 'Real notes shared by Little Minds families.',
            cards: [
              { cardKey: 'tm1', title: 'Aisha Kapoor', subtitle: 'Mother of Neil (Preschool)', statValue: '★★★★★', description: 'Neil runs into the forest-green gate every morning excited to water the garden and show us his paintings!', imageUrl: '/images/edukids-students.jpg' },
              { cardKey: 'tm2', title: 'Rohan Mehta', subtitle: 'Father of Tara (K-Prep)', statValue: '★★★★★', description: 'The live GPS school bus map and effortless digital leave letters give us complete peace of mind.', imageUrl: '/images/teachers-class.jpg' },
              { cardKey: 'tm3', title: 'Nandini Rao', subtitle: 'Mother of Kabir (Toddler)', statValue: '★★★★★', description: 'Such patient, joyful teachers who truly know every child by temperament and curiosity.', imageUrl: '/images/hero-kids.jpg' },
            ],
          },
        ],
      },
      {
        slug: 'about',
        title: 'Our Story',
        navLabel: 'Our Story',
        showInHeader: true,
        showInFooter: true,
        heroBadge: '24+ Years of Joy',
        heroTitle: 'Rooted in Play, Safety, and Family Trust',
        heroSubtitle: 'Discover how Little Minds blends gentle early-years pedagogy with live parent communication.',
        sections: [
          {
            sectionKey: 'story_highlights',
            sectionType: 'safe_space',
            title: 'How Our Campus Works',
            subtitle: 'Connected with Multi-School ERP for real-time bus GPS, digital leave notes & instant newsletters.',
            cards: [
              { cardKey: 'st_h1', title: 'Play-Led Wonder', description: 'Unrushed creative exploration builds deep confidence.', iconName: 'Sparkles', accentColor: '#FF5E3A' },
              { cardKey: 'st_h2', title: 'Parent Peace of Mind', description: 'Direct leave letters & bus alerts right in Edukids App.', iconName: 'Bus', accentColor: '#0D5C46' },
            ],
          },
        ],
      },
      {
        slug: 'programs',
        title: 'Early Learning Programs',
        navLabel: 'Programs',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Toddler to K-Prep',
        heroTitle: 'Programs Tailored to Every Stage',
        heroSubtitle: 'Warm transitions from first steps at 18 months to confident Kindergarten readiness.',
        sections: [
          {
            sectionKey: 'prog_all',
            sectionType: 'milestones_grid',
            title: 'Age Cohorts',
            subtitle: 'Morning and extended enrichment tracks.',
            cards: [
              { cardKey: 'lp1', title: 'Toddler Nest', badgeText: '18m–2.5y', description: 'Sensory music, fine motor coordination, and joyful socializing.', imageUrl: '/images/hero-kids.jpg', accentColor: '#0D5C46' },
              { cardKey: 'lp2', title: 'Preschool Studio', badgeText: '2.5–4y', description: 'Imagination corners, early phonics, outdoor ecology, and counting.', imageUrl: '/images/little-minds-kids.jpg', accentColor: '#FF5E3A' },
              { cardKey: 'lp3', title: 'Kindergarten Prep', badgeText: '4–6y', description: 'Phonics reading fluency, inquiry science & primary readiness.', imageUrl: '/images/montessori-classroom.jpg', accentColor: '#F59E0B' },
            ],
          },
        ],
      },
      {
        slug: 'gallery',
        title: 'Day in the Life Gallery',
        navLabel: 'Gallery',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Bright Joyful Days',
        heroTitle: 'Moments Across Classrooms & Playgrounds',
        heroSubtitle: 'Every corner inspires curiosity and friendship.',
        sections: [
          {
            sectionKey: 'gal_full',
            sectionType: 'gallery_collage',
            title: 'Campus Photo Collage',
            subtitle: 'Art, outdoor play, and reading corners.',
            cards: [
              { cardKey: 'lg1', title: 'Creative Painting Circle', imageUrl: '/images/little-minds-kids.jpg', badgeText: 'Studio' },
              { cardKey: 'lg2', title: 'Adventure Play Lawn', imageUrl: '/images/playground-kids.jpg', badgeText: 'Outdoors' },
              { cardKey: 'lg3', title: 'Guided Story Time', imageUrl: '/images/teachers-class.jpg', badgeText: 'Reading' },
            ],
          },
        ],
      },
      {
        slug: 'reviews',
        title: 'Parent Reviews',
        navLabel: 'Reviews',
        showInHeader: true,
        showInFooter: true,
        heroBadge: '4.9/5 Parent Rating',
        heroTitle: 'Families Share Their Little Minds Stories',
        heroSubtitle: 'Trusted across 400+ families for compassionate educators and seamless bus safety.',
        sections: [
          {
            sectionKey: 'reviews_all',
            sectionType: 'testimonials_grid',
            title: 'Verified Parent Reviews',
            subtitle: 'Real feedback from our active families.',
            cards: [
              { cardKey: 'lr1', title: 'Aisha Kapoor', subtitle: 'Mother of Neil', statValue: '★★★★★', description: 'The safest, warmest preschool experience we could ask for.' },
              { cardKey: 'lr2', title: 'Rohan Mehta', subtitle: 'Father of Tara', statValue: '★★★★★', description: 'Love getting daily photo updates & instant bus tracking.' },
            ],
          },
        ],
      },
      {
        slug: 'admissions',
        title: 'Admissions & Tour',
        navLabel: 'Admissions',
        showInHeader: true,
        showInFooter: true,
        heroBadge: '2026–27 Admissions',
        heroTitle: 'Apply to Little Minds',
        heroSubtitle: 'Complete the brief form below to reserve a seat or family campus tour.',
        sections: [
          {
            sectionKey: 'lm_adm',
            sectionType: 'admissions_form',
            title: 'Admission Application',
            subtitle: 'Synced instantly to Little Minds ERP.',
            cards: [],
          },
        ],
      },
      {
        slug: 'contact',
        title: 'Contact & Visit',
        navLabel: 'Contact',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'Campus Concierge',
        heroTitle: 'Book a Visit or Ask a Question',
        heroSubtitle: 'We welcome morning tours Monday through Saturday.',
        sections: [
          {
            sectionKey: 'lm_cnt',
            sectionType: 'contact_form',
            title: 'Message Little Minds',
            subtitle: 'Automated SMTP receipt & priority tour scheduling.',
            cards: [],
          },
        ],
      },
    ],
  },
  {
    schoolCode: 'HORIZON',
    slug: 'kiden',
    name: 'Horizon Kiden Kindergarten',
    templateKey: 'kiden',
    tagline: 'We Help to Develop Your Children — Bright Design, Happy Kids',
    primaryColor: '#0D6E7D',
    secondaryColor: '#F59E0B',
    accentColor: '#EF4444',
    backgroundColor: '#FFFDF7',
    isPrimaryForSchool: false,
    customDomain: 'kiden.multischoolerp.local',
    seoTitle: 'Horizon Kiden Kindergarten | Demo School Showcase',
    seoDescription: 'Classic Kiden Kindergarten multi-page site connected to Multi-School ERP.',
    header: {
      logoText: 'Horizon Kiden',
      logoSubtext: 'Kindergarten & K-12',
      logoBadgeColor: '#0D6E7D',
      announcementText: 'Demo School Showcase Active at /demo-school',
      ctaLabel: 'Open Classic Site →',
      ctaHref: '/demo-school',
      showLoginButton: true,
      menuItems: [
        { id: 'k1', label: 'Home', slug: 'home', href: '/demo-school', visible: true, sortOrder: 1 },
        { id: 'k2', label: 'About Us', slug: 'about', href: '/demo-school/about', visible: true, sortOrder: 2 },
        { id: 'k3', label: 'Classes', slug: 'classes', href: '/demo-school/classes', visible: true, sortOrder: 3 },
        { id: 'k4', label: 'Teachers', slug: 'teachers', href: '/demo-school/teachers', visible: true, sortOrder: 4 },
        { id: 'k5', label: 'Admissions', slug: 'admissions', href: '/demo-school/admissions', visible: true, sortOrder: 5 },
      ],
    },
    footer: {
      brandWordmark: 'Horizon Kiden Kindergarten',
      tagline: 'Interactive learning campus with live admissions, fee calculator & campus gallery.',
      ctaBannerTitle: 'Visit Classic Kiden Campus Site',
      ctaBannerSubtitle: 'Available anytime at /demo-school alongside Edukids, Discovery House & Little Minds.',
      ctaBannerBtnLabel: 'Open /demo-school →',
      ctaBannerBtnHref: '/demo-school',
      newsletterEnabled: false,
      contactAddress: 'Plot 14, Knowledge Park Phase II, Pune',
      contactPhone: '+91-98200-11223',
      contactEmail: 'admissions@horizonacademy.edu',
      copyrightText: '© 2026 Horizon International Academy',
      columns: [],
    },
    pages: [
      {
        slug: 'home',
        title: 'Kiden Home',
        navLabel: 'Home',
        showInHeader: true,
        showInFooter: true,
        heroBadge: 'A Safe Place to Learn & Grow',
        heroTitle: 'We Help to Develop Your Children',
        heroSubtitle: 'Play Group, Nursery, LKG & UKG tracks wired directly into Multi-School ERP.',
        sections: [
          {
            sectionKey: 'hero',
            sectionType: 'hero',
            title: 'We Help to Develop Your Children',
            subtitle: 'Explore the dedicated Kiden multi-page route at /demo-school or manage programs directly here.',
            ctaLabel: 'Open Classic /demo-school →',
            ctaHref: '/demo-school',
            cards: [
              { cardKey: 'kd1', title: 'Play Group (2–3 yrs)', description: 'Sensory circle & guided exploration.', iconName: 'Sparkles', accentColor: '#0D6E7D' },
              { cardKey: 'kd2', title: 'Nursery (3–4 yrs)', description: 'Phonics rhythm & joyful art.', iconName: 'Star', accentColor: '#F59E0B' },
            ],
          },
        ],
      },
    ],
  },
];

export async function runWebsitesSeed(): Promise<void> {
  await ensureWebsitesSchema();

  // Ensure Little Minds customer school exists cleanly without altering HORIZON (id=1) or OAKRIDGE
  const planRows = await queryRows<IdRow>(`SELECT id FROM subscription_plans ORDER BY id ASC LIMIT 1`);
  const planId = planRows[0]?.id ?? null;

  await execResult(
    `INSERT INTO schools (code, name, slug, domain, email, phone, address, subscription_plan_id, status, theme_color, max_students)
     VALUES ('LITTLEMINDS', 'Little Minds Early Learning Academy', 'little-minds', 'littleminds.multischoolerp.local', 'care@littleminds.edu', '+91-80-4990-7788', '104 Emerald Blossom Road, Indiranagar, Bengaluru', ?, 'active', '#0D5C46', 900)
     ON DUPLICATE KEY UPDATE name = VALUES(name), email = VALUES(email), phone = VALUES(phone), theme_color = VALUES(theme_color)`,
    [planId]
  );

  const schoolRows = await queryRows<RowDataPacket & { id: number; code: string }>(`SELECT id, code FROM schools`);
  const schoolByCode = new Map(schoolRows.map((s) => [String(s.code), Number(s.id)]));

  for (const spec of WEBSITES_SEED) {
    const existingWeb = await queryRows<IdRow>(`SELECT id FROM websites WHERE slug = ? LIMIT 1`, [spec.slug]);
    const schoolId = schoolByCode.get(spec.schoolCode) ?? schoolRows[0]?.id ?? null;
    if (existingWeb[0]) continue;

    const webRes = await execResult(
      `INSERT INTO websites (school_id, slug, name, template_key, tagline, primary_color, secondary_color, accent_color, background_color, is_published, is_primary_for_school, custom_domain, seo_title, seo_description, header_json, footer_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
      [
        schoolId,
        spec.slug,
        spec.name,
        spec.templateKey,
        spec.tagline,
        spec.primaryColor,
        spec.secondaryColor,
        spec.accentColor,
        spec.backgroundColor,
        spec.isPrimaryForSchool ? 1 : 0,
        spec.customDomain,
        spec.seoTitle,
        spec.seoDescription,
        JSON.stringify(spec.header),
        JSON.stringify(spec.footer),
      ]
    );
    const websiteId = webRes.insertId;

    for (let pi = 0; pi < spec.pages.length; pi++) {
      const p = spec.pages[pi]!;
      const pRes = await execResult(
        `INSERT INTO website_pages (website_id, slug, title, nav_label, show_in_header, show_in_footer, hero_title, hero_subtitle, hero_badge, seo_title, seo_description, status, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`,
        [
          websiteId,
          p.slug,
          p.title,
          p.navLabel,
          p.showInHeader ? 1 : 0,
          p.showInFooter ? 1 : 0,
          p.heroTitle,
          p.heroSubtitle,
          p.heroBadge,
          p.title,
          p.heroSubtitle,
          pi + 1,
        ]
      );
      const pageId = pRes.insertId;

      for (let si = 0; si < p.sections.length; si++) {
        const s = p.sections[si]!;
        const sRes = await execResult(
          `INSERT INTO website_sections (website_id, page_id, section_key, section_type, title, subtitle, badge_text, cta_label, cta_href, secondary_cta_label, secondary_cta_href, layout_variant, background_style, content_json, is_visible, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          [
            websiteId,
            pageId,
            s.sectionKey,
            s.sectionType,
            s.title,
            s.subtitle,
            s.badgeText ?? null,
            s.ctaLabel ?? null,
            s.ctaHref ?? null,
            s.secondaryCtaLabel ?? null,
            s.secondaryCtaHref ?? null,
            s.layoutVariant ?? 'default',
            s.backgroundStyle ?? 'default',
            JSON.stringify(s.content ?? {}),
            si + 1,
          ]
        );
        const sectionId = sRes.insertId;

        for (let ci = 0; ci < s.cards.length; ci++) {
          const c = s.cards[ci]!;
          await execResult(
            `INSERT INTO website_cards (website_id, page_id, section_id, card_key, title, subtitle, description, badge_text, stat_value, stat_label, image_url, icon_name, accent_color, link_label, link_href, meta_json, is_visible, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
            [
              websiteId,
              pageId,
              sectionId,
              c.cardKey,
              c.title,
              c.subtitle ?? null,
              c.description ?? null,
              c.badgeText ?? null,
              c.statValue ?? null,
              c.statLabel ?? null,
              c.imageUrl ?? null,
              c.iconName ?? 'Sparkles',
              c.accentColor ?? spec.primaryColor,
              c.linkLabel ?? null,
              c.linkHref ?? null,
              JSON.stringify(c.meta ?? {}),
              ci + 1,
            ]
          );
        }
      }
    }
  }

  // Seed default Customer & Website granular permissions if table empty
  const existingPerms = await queryRows<RowDataPacket>(`SELECT COUNT(*) AS cnt FROM website_customer_permissions`);
  if (Number(existingPerms[0]?.cnt ?? 0) === 0) {
    const users = await queryRows<RowDataPacket & { id: number; email: string }>(`SELECT id, email FROM users`);
    const webs = await queryRows<RowDataPacket & { id: number; slug: string }>(`SELECT id, slug FROM websites`);
    const uByEmail = new Map(users.map((u) => [String(u.email), Number(u.id)]));
    const wBySlug = new Map(webs.map((w) => [String(w.slug), Number(w.id)]));

    const horizonId = schoolByCode.get('HORIZON') ?? 1;
    const oakridgeId = schoolByCode.get('OAKRIDGE') ?? 2;

    const uPrincipal = uByEmail.get('principal@horizon.local');
    const uOakAdmin = uByEmail.get('admin@oakridge.local');
    const uParent = uByEmail.get('parent@horizon.local');
    const wEdukids = wBySlug.get('edukids');
    const wDiscovery = wBySlug.get('discovery-house');

    if (uPrincipal && wEdukids) {
      await execResult(
        `INSERT INTO website_customer_permissions (user_id, school_id, website_id, can_view, can_edit_header, can_edit_footer, can_edit_pages, can_edit_sections, can_edit_cards, can_manage_theme, can_delete, notes)
         VALUES (?, ?, ?, 1, 1, 1, 1, 1, 1, 1, 0, 'Horizon Principal: full CMS editing on Edukids website without site deletion')`,
        [uPrincipal, horizonId, wEdukids]
      );
    }
    if (uOakAdmin && wDiscovery) {
      await execResult(
        `INSERT INTO website_customer_permissions (user_id, school_id, website_id, can_view, can_edit_header, can_edit_footer, can_edit_pages, can_edit_sections, can_edit_cards, can_manage_theme, can_delete, notes)
         VALUES (?, ?, ?, 1, 1, 1, 1, 1, 1, 1, 0, 'Oakridge Campus Director: manages Discovery House Montessori website')`,
        [uOakAdmin, oakridgeId, wDiscovery]
      );
    }
    if (uParent && wEdukids) {
      await execResult(
        `INSERT INTO website_customer_permissions (user_id, school_id, website_id, can_view, can_edit_header, can_edit_footer, can_edit_pages, can_edit_sections, can_edit_cards, can_manage_theme, can_delete, notes)
         VALUES (?, ?, ?, 1, 0, 0, 0, 0, 1, 0, 0, 'Parent Community Lead: view Edukids CMS & edit spotlight cards only')`,
        [uParent, horizonId, wEdukids]
      );
    }
  }
}

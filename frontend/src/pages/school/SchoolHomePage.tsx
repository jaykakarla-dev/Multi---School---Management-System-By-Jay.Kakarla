import { FacultyPortrait } from './FacultyPortrait';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  HeartHandshake,
  Palette,
  ShieldCheck,
  Smile,
  Sparkles,
  Sprout,
  Star,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { CLASS_PROGRAMS, TEACHERS_LIST } from './schoolData';

interface NewsItem {
  id: number;
  title: string;
  body: string;
  priority: string;
  created_at: string;
}

const FOUR_PROGRAMS = [
  { slug: 'play-group', title: 'Play Group', age: '2 – 3 Years', bg: 'bg-rose-500', icon: Smile, desc: 'Sensory toys, music, gentle transition & cushioned play.' },
  { slug: 'nursery', title: 'Nursery', age: '3 – 4 Years', bg: 'bg-lime-500', icon: Sprout, desc: 'Phonics songs, garden curiosity, color & shape play.' },
  { slug: 'lkg', title: 'LKG', age: '4 – 5 Years', bg: 'bg-sky-500', icon: BookOpen, desc: 'Early reading, math beads, science discovery & games.' },
  { slug: 'ukg', title: 'UKG', age: '5 – 6 Years', bg: 'bg-amber-400', icon: Star, desc: 'Fluent literacy, robotics blocks, sports & confidence.' },
];

export function SchoolHomePage() {
  const reduceMotion = useReducedMotion();
  const [news, setNews] = useState<NewsItem[]>([]);

  useEffect(() => {
    apiRequest<{ news: NewsItem[] }>('/api/v1/public/school-showcase')
      .then((res) => setNews(res.news.slice(0, 3)))
      .catch(() => null);
  }, []);

  return (
    <div>
      {/* Bright Sunlit Hero Section matching Kiden */}
      <section className="atlas-public-hero relative overflow-hidden bg-gradient-to-br from-[#FFFDF7] via-[#FEF9E7] to-[#E6F7F9] py-12 sm:py-20 px-4 sm:px-6">
        <div className="mx-auto school-site-width grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6 space-y-5"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white px-4 py-1.5 text-xs font-extrabold text-[#0D6E7D] shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              A Safe Place to Learn, Play & Grow
            </span>
            <h1 className="text-4xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight text-slate-900 leading-[1.1]">
              We Help to Develop{' '}
              <span className="text-[#0D6E7D] underline decoration-amber-400 decoration-4 underline-offset-4">
                Your Children.
              </span>
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              From joyful Play Group, Nursery, LKG & UKG discovery rooms to STEM Innovation High School — every child thrives with caring educators, adventure playgrounds, biometric safety, and live GPS transport.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/demo-school/admissions"
                className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-md hover:bg-amber-300 hover:-translate-y-0.5 transition"
              >
                <span>Book a Visit</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/demo-school/classes"
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#0D6E7D] bg-white px-6 py-3.5 text-sm font-extrabold text-[#0D6E7D] hover:bg-teal-50 transition"
              >
                <span>Explore Classes</span>
              </Link>
            </div>
            <div className="flex flex-wrap gap-6 pt-3 text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Safe Environment</span>
              <span className="inline-flex items-center gap-1.5"><Award className="h-4 w-4 text-amber-500" /> Qualified Teachers</span>
              <span className="inline-flex items-center gap-1.5"><Palette className="h-4 w-4 text-rose-500" /> Fun Playgrounds</span>
            </div>
          </motion.div>

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="lg:col-span-6 relative"
          >
            <div className="rounded-[32px] border-4 border-white bg-white shadow-2xl overflow-hidden">
              <img
                src="/images/hero-kids.jpg"
                alt="Happy children learning in sunlit kindergarten classroom"
                className="w-full h-[360px] sm:h-[420px] object-cover"
              />
            </div>
            <div className="hidden sm:flex items-center gap-3 absolute -bottom-5 start-6 rounded-2xl border border-amber-200 bg-white px-4 py-3 shadow-xl">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-slate-950 font-extrabold">98%</div>
              <div className="text-xs">
                <div className="font-extrabold text-slate-900">Parent Happiness</div>
                <div className="text-slate-500">Live Attendance & GPS Safety</div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Our Programs (4 Signature Colored Cards -> Navigate to Class Detail Pages) */}
      <section className="py-16 px-4 sm:px-6 bg-white">
        <div className="mx-auto school-site-width space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">Our Programs</h2>
            <p className="mx-auto max-w-2xl text-sm text-slate-500">
              We provide a safe, happy, and creative environment for your child's growth — click any program to open its full syllabus & routine page.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FOUR_PROGRAMS.map((prog) => {
              const Icon = prog.icon;
              return (
                <Link
                  key={prog.slug}
                  to={`/demo-school/classes/${prog.slug}`}
                  className="group rounded-3xl border border-slate-200 bg-[#FFFDF7] p-6 text-center shadow-xs hover:shadow-xl hover:-translate-y-1.5 hover:border-teal-300 transition-all duration-200"
                >
                  <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${prog.bg} text-white shadow-md group-hover:scale-110 transition-transform`}>
                    <Icon className="h-8 w-8" />
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-slate-900">{prog.title}</h3>
                  <div className="text-xs font-bold text-[#0D6E7D] mt-0.5">{prog.age}</div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">{prog.desc}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-[#0D6E7D] group-hover:underline">
                    View Program <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Our Kindergarten & School Split Preview */}
      <section className="py-16 px-4 sm:px-6 bg-[#FEF9E7]/70 border-y border-amber-100">
        <div className="mx-auto school-site-width grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="rounded-[28px] border-4 border-white shadow-xl overflow-hidden">
            <img
              src="/images/teachers-class.jpg"
              alt="Caring educator helping young learners with STEM blocks"
              className="w-full h-80 sm:h-96 object-cover"
            />
          </div>
          <div className="space-y-4">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-600">About Our School</span>
            <h2 className="text-3xl font-extrabold text-slate-900">Building Curiosity, Confidence & Lifelong Joy</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              We focus on building creativity, social skills, and strong STEM foundations through interactive learning rooms, outdoor adventure parks, and dedicated teacher mentorship.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
              <div className="rounded-2xl bg-white p-3.5 border border-amber-200 font-bold text-slate-800 flex items-center gap-2">
                <HeartHandshake className="h-4 w-4 text-rose-500" /> Small 1:10 Ratio
              </div>
              <div className="rounded-2xl bg-white p-3.5 border border-amber-200 font-bold text-slate-800 flex items-center gap-2">
                <Users className="h-4 w-4 text-teal-600" /> Parent Live App
              </div>
            </div>
            <div className="pt-2">
              <Link
                to="/demo-school/about"
                className="inline-flex items-center gap-2 rounded-full bg-[#0D6E7D] px-6 py-3 text-xs font-extrabold text-white hover:bg-teal-700 transition"
              >
                <span>Learn More About Us</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Our Classes & Playground Showcase Preview */}
      <section className="py-16 px-4 sm:px-6 bg-white">
        <div className="mx-auto school-site-width space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-600">Campus Life & Classes</span>
              <h2 className="text-3xl font-extrabold text-slate-900">Our Classes & Adventure Playground</h2>
            </div>
            <Link to="/demo-school/classes" className="text-xs font-extrabold text-[#0D6E7D] hover:underline">
              Explore All {CLASS_PROGRAMS.length} Classes →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CLASS_PROGRAMS.slice(3).map((cls) => (
              <Link
                key={cls.slug}
                to={`/demo-school/classes/${cls.slug}`}
                className="group rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all"
              >
                <img src={cls.image} alt={cls.name} className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300" />
                <div className="p-5 space-y-2">
                  <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${cls.badgeColor}`}>{cls.ageGroup}</span>
                  <h3 className="text-lg font-extrabold text-slate-900">{cls.name}</h3>
                  <p className="text-xs text-slate-600">{cls.summary}</p>
                  <div className="pt-2 flex items-center justify-between text-xs font-bold text-[#0D6E7D]">
                    <span>₹{cls.quarterlyFee.toLocaleString()} / qtr</span>
                    <span>View Details →</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Playground & Gallery Highlight Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4">
            <Link to="/demo-school/gallery" className="group relative rounded-3xl overflow-hidden shadow-md">
              <img src="/images/playground-kids.jpg" alt="Kids outdoor playground" className="w-full h-64 object-cover group-hover:scale-105 transition-transform duration-300" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-transparent to-transparent flex items-end p-6">
                <div className="text-white">
                  <div className="text-xs font-bold uppercase text-amber-300">Kids Adventure Play Park</div>
                  <div className="text-xl font-extrabold">Explore Playground & Outdoor Gallery →</div>
                </div>
              </div>
            </Link>
            <Link to="/demo-school/fees" className="group relative rounded-3xl overflow-hidden shadow-md">
              <img src="/images/campus-building.jpg" alt="School building and yellow bus" className="w-full h-64 object-cover group-hover:scale-105 transition-transform duration-300" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-transparent to-transparent flex items-end p-6">
                <div className="text-white">
                  <div className="text-xs font-bold uppercase text-emerald-300">Transparent Fee Structure & GPS Bus</div>
                  <div className="text-xl font-extrabold">Calculate Fees & Apply Online →</div>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Our Teachers Preview */}
      <section className="py-16 px-4 sm:px-6 bg-[#F0FDFA] border-t border-teal-100">
        <div className="mx-auto school-site-width space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0D6E7D]">Dedicated Mentors</span>
              <h2 className="text-3xl font-extrabold text-slate-900">Meet Our Amazing Teachers</h2>
            </div>
            <Link to="/demo-school/teachers" className="text-xs font-extrabold text-[#0D6E7D] hover:underline">
              View All {TEACHERS_LIST.length} Educators →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {TEACHERS_LIST.slice(0, 3).map((t) => (
              <Link key={t.id} to={'/demo-school/teachers/'+t.id} className="depth-card rounded-3xl border border-teal-100 bg-white p-5 shadow-xs flex items-start gap-4">
                <div className="w-16 shrink-0"><FacultyPortrait teacher={t}/></div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">{t.name}</h3>
                  <div className="text-xs font-bold text-[#0D6E7D]">{t.role}</div>
                  <p className="mt-1 text-xs text-slate-600">{t.bio}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Dark Teal CTA Banner matching Kiden */}
      <section className="bg-[#0D6E7D] text-white py-14 px-4 sm:px-6 text-center">
        <div className="mx-auto max-w-3xl space-y-4">
          <h2 className="text-3xl sm:text-4xl font-extrabold">Let's Build a Brighter Future Together!</h2>
          <p className="text-sm text-teal-100">Schedule a guided campus & playground visit or submit an online admission inquiry for 2026–27.</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/demo-school/admissions" className="rounded-full bg-amber-400 px-6 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-300 transition">
              Book a Visit →
            </Link>
            <Link to="/demo-school/contact" className="rounded-full border border-white/40 px-6 py-3 text-sm font-bold text-white hover:bg-white/10 transition">
              Contact Admissions Office
            </Link>
          </div>
        </div>
      </section>

      {/* Latest News Preview */}
      <section className="py-16 px-4 sm:px-6 bg-white">
        <div className="mx-auto school-site-width space-y-8">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-600">Stay Updated</span>
              <h2 className="text-3xl font-extrabold text-slate-900">Latest Campus News & Circulars</h2>
            </div>
            <Link to="/demo-school/news" className="text-xs font-extrabold text-[#0D6E7D] hover:underline">View All News →</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {news.map((n) => (
              <Link
                key={n.id}
                to={`/demo-school/news/${n.id}`}
                className="rounded-3xl border border-slate-200 bg-[#FFFDF7] p-5 hover:shadow-lg hover:-translate-y-1 transition-all space-y-2"
              >
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0D6E7D]">
                  <Calendar className="h-3.5 w-3.5" /> {new Date(n.created_at).toLocaleDateString()}
                </div>
                <h3 className="text-base font-extrabold text-slate-900">{n.title}</h3>
                <p className="text-xs text-slate-600 line-clamp-3">{n.body}</p>
                <div className="text-xs font-extrabold text-amber-600 pt-1">Read Full Circular →</div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Camera, X } from 'lucide-react';

interface GalleryItem {
  id: string;
  title: string;
  category: 'Campus & Architecture' | 'Playground & Sports' | 'Classrooms & Labs';
  src: string;
  caption: string;
}

const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'campus-front',
    title: 'Main Academic Block & Lawn',
    category: 'Campus & Architecture',
    src: '/images/campus-building.jpg',
    caption: 'Solar-ready bright campus wings with dedicated pedestrian pick-up lanes and ZKTeco gate security.',
  },
  {
    id: 'play-park',
    title: 'Cushioned Adventure Play Park',
    category: 'Playground & Sports',
    src: '/images/playground-kids.jpg',
    caption: 'Anti-slip EPDM turf, toddler slides, balance obstacles, and shaded seating supervised by sports coaches.',
  },
  {
    id: 'art-corner',
    title: 'Montessori Sensory Studio',
    category: 'Classrooms & Labs',
    src: '/images/hero-kids.jpg',
    caption: 'Sunlit kindergarten classrooms stocked with natural wooden blocks, phonics cards, and watercolors.',
  },
  {
    id: 'stem-class',
    title: 'Guided STEM & Storytelling Room',
    category: 'Classrooms & Labs',
    src: '/images/teachers-class.jpg',
    caption: 'Low 1:10 educator-to-child ratio encouraging curiosity, collaborative science trays, and joyful reading.',
  },
  {
    id: 'turf-recess',
    title: 'Outdoor Physical Education Bay',
    category: 'Playground & Sports',
    src: '/images/playground-kids.jpg',
    caption: 'Daily guided outdoor movement sessions building stamina, coordination, and teamwork.',
  },
  {
    id: 'smart-wing',
    title: 'Green Eco-Courtyard',
    category: 'Campus & Architecture',
    src: '/images/campus-building.jpg',
    caption: 'Air-purified botanical gardens and open amphitheater for morning yoga and parent showcase events.',
  },
];

const FILTERS = ['All', 'Campus & Architecture', 'Playground & Sports', 'Classrooms & Labs'] as const;

export function SchoolGalleryPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [lightbox, setLightbox] = useState<GalleryItem | null>(null);
  const reduced = useReducedMotion();

  const items = filter === 'All' ? GALLERY_ITEMS : GALLERY_ITEMS.filter((g) => g.category === filter);

  return (
    <div className="py-12">
      <section className="mx-auto school-site-width px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-700">
              <Camera className="h-3.5 w-3.5" /> Campus Life & Facilities
            </span>
            <h1 className="mt-3 text-4xl font-black text-slate-900">Campus Gallery & Playgrounds</h1>
            <p className="mt-2 max-w-2xl text-slate-600">
              Take a closer look at our sunlit classrooms, cushioned kids playground, smart science studios, and green academic buildings.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${
                  filter === f ? 'bg-[#0D6E7D] text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:border-teal-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item, i) => (
            <motion.button
              type="button"
              key={item.id}
              onClick={() => setLightbox(item)}
              initial={reduced ? undefined : { opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25, delay: i * 0.04 }}
              className="group text-left overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm hover:shadow-xl transition"
            >
              <div className="relative h-56 overflow-hidden">
                <img
                  src={item.src}
                  alt={item.title}
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3 left-3 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-slate-800 shadow-xs">
                  {item.category}
                </span>
              </div>
              <div className="p-5">
                <h2 className="text-base font-black text-slate-900">{item.title}</h2>
                <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{item.caption}</p>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      <AnimatePresence>{lightbox && <GalleryPreview item={lightbox} close={()=>setLightbox(null)} advance={direction=>{
        const index=items.findIndex(i=>i.id===lightbox.id);
        setLightbox(items[(index+direction+items.length)%items.length]);
      }}/>}</AnimatePresence>
    </div>
  );
}

function GalleryPreview({item,close,advance}:{item:GalleryItem;close:()=>void;advance:(direction:number)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const reduced=useReducedMotion();
  useEffect(()=>{
    const element=dialog.current!;
    const trigger=document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element.showModal();
    return ()=>{element.close();trigger?.focus({preventScroll:true});};
  },[]);
  return <motion.dialog aria-label={item.title} ref={dialog} className="atlas-gallery" onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target===dialog.current) {const box=dialog.current.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close();}}}
    onKeyDown={e=>{if(e.key==='ArrowRight')advance(1);if(e.key==='ArrowLeft')advance(-1);}}
    initial={reduced?false:{opacity:0,y:12,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:reduced?0:6}} transition={{duration:reduced?0:.22}}>
    <div className="relative"><img src={item.src} alt={item.title}/><button autoFocus type="button" className="gallery-close" onClick={close} aria-label="Close gallery preview"><X size={18}/></button></div>
    <div className="p-4 sm:p-6"><small>{item.category}</small><h2 className="text-lg font-extrabold">{item.title}</h2><p className="mt-1 text-sm">{item.caption}</p>
    <div className="mt-3 flex gap-2"><button className="app-panel" onClick={()=>advance(-1)}>Previous</button><button className="app-panel" onClick={()=>advance(1)}>Next</button></div></div>
  </motion.dialog>;
}

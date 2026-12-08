import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Download, Printer, Receipt } from 'lucide-react';
import { CLASS_PROGRAMS } from './schoolData';
import { PrintPreviewModal } from '../../components/ui/PrintPreviewModal';
import { DownloadPreviewModal } from '../../components/ui/DownloadPreviewModal';

const OPTIONAL_ADDONS = [
  { key: 'transport', label: 'Live GPS School Bus (Zone A)', fee: 3200 },
  { key: 'meals', label: 'Nutritious Hot Lunch & Snack Plan', fee: 2400 },
  { key: 'robotics', label: 'After-School Robotics & Sports Club', fee: 1800 },
];

export function SchoolFeesPage() {
  const [selectedSlug, setSelectedSlug] = useState(CLASS_PROGRAMS[0].slug);
  const [addons, setAddons] = useState<string[]>(['transport']);
  const [annualDiscount, setAnnualDiscount] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  const selectedClass = CLASS_PROGRAMS.find((c) => c.slug === selectedSlug) ?? CLASS_PROGRAMS[0];

  const breakdown = useMemo(() => {
    const tuition = selectedClass.quarterlyFee;
    const activity = 1250;
    const addonTotal = OPTIONAL_ADDONS.filter((a) => addons.includes(a.key)).reduce((sum, a) => sum + a.fee, 0);
    const quarterlyTotal = tuition + activity + addonTotal;
    const annualRaw = quarterlyTotal * 4;
    const discountAmount = annualDiscount ? Math.round(annualRaw * 0.08) : 0;
    return {
      tuition,
      activity,
      addonTotal,
      quarterlyTotal,
      annualTotal: annualRaw - discountAmount,
      discountAmount,
    };
  }, [selectedClass, addons, annualDiscount]);

  const toggleAddon = (key: string) => {
    setAddons((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const feeRows = CLASS_PROGRAMS.map((c) => ({
    Program: c.name,
    Category: c.category,
    AgeGroup: c.ageGroup,
    QuarterlyTuitionINR: c.quarterlyFee,
    ActivityLabINR: 1250,
    QuarterlyBaseTotalINR: c.quarterlyFee + 1250,
  }));

  return (
    <div className="py-12">
      <section className="mx-auto school-site-width px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
              <Receipt className="h-3.5 w-3.5" /> Transparent Fee Structure
            </span>
            <h1 className="mt-3 text-4xl font-black text-slate-900">Tuition, Facilities & Interactive Fee Calculator</h1>
            <p className="mt-2 max-w-2xl text-slate-600">
              Zero hidden charges. Calculate your quarterly or annual schedule with optional GPS transport, meal plan, and club add-ons.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-xs"
            >
              <Printer className="h-3.5 w-3.5 text-teal-700" /> Print Fee Schedule
            </button>
            <button
              type="button"
              onClick={() => setDownloadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 shadow-xs"
            >
              <Download className="h-3.5 w-3.5" /> Download Fee Sheet
            </button>
          </div>
        </div>

        {/* Interactive Calculator */}
        <div className="mt-10 grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-black text-slate-900">
              <Calculator className="h-4 w-4 text-teal-700" /> Customize Your Tuition Plan
            </div>

            <div className="mt-6">
              <label htmlFor="fee-program" className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Select Program / Grade
              </label>
              <SearchableSelect
                id="fee-program"
                value={selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value)}
                className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 focus:border-teal-600 focus:outline-hidden"
              >
                {CLASS_PROGRAMS.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name} ({c.ageGroup}) — ₹{c.quarterlyFee.toLocaleString('en-IN')}/qtr
                  </option>
                ))}
              </SearchableSelect>
            </div>

            <div className="mt-6">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">2. Optional Campus Facilities (per quarter)</div>
              <div className="mt-3 space-y-2.5">
                {OPTIONAL_ADDONS.map((addon) => {
                  const active = addons.includes(addon.key);
                  return (
                    <label
                      key={addon.key}
                      className={`flex items-center justify-between rounded-2xl border p-3.5 cursor-pointer transition ${
                        active ? 'border-teal-500 bg-teal-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleAddon(addon.key)}
                          className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                        />
                        <span className="text-sm font-semibold text-slate-800">{addon.label}</span>
                      </div>
                      <span className="text-xs font-extrabold text-teal-800">+₹{addon.fee.toLocaleString('en-IN')}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="mt-6 flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 p-4 cursor-pointer">
              <div>
                <div className="text-sm font-extrabold text-slate-900">Pay Annually (8% Early-Bird Savings)</div>
                <div className="text-xs text-slate-600">Lock full-year tuition + UPI instant receipt in ERP Parent Portal.</div>
              </div>
              <input
                type="checkbox"
                checked={annualDiscount}
                onChange={(e) => setAnnualDiscount(e.target.checked)}
                className="h-5 w-5 rounded border-amber-400 text-amber-500 focus:ring-amber-500"
              />
            </label>
          </div>

          <div className="lg:col-span-5 rounded-3xl bg-[#0D6E7D] p-6 sm:p-8 text-white shadow-xl flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-amber-300">Estimated Estimate</div>
              <h2 className="mt-1 text-2xl font-black">{selectedClass.name}</h2>

              <div className="mt-6 space-y-3 border-t border-white/15 pt-5 text-sm">
                <div className="flex justify-between">
                  <span className="text-teal-100">Quarterly Tuition</span>
                  <span className="font-bold">₹{breakdown.tuition.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-teal-100">Smartboard, Kit & Lab Access</span>
                  <span className="font-bold">₹{breakdown.activity.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-teal-100">Selected Facilities ({addons.length})</span>
                  <span className="font-bold">₹{breakdown.addonTotal.toLocaleString('en-IN')}</span>
                </div>
                {annualDiscount && (
                  <div className="flex justify-between text-amber-300 font-bold">
                    <span>8% Annual Discount Saved</span>
                    <span>-₹{breakdown.discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              <div className="mt-6 rounded-2xl bg-white/10 p-5">
                <div className="text-xs text-teal-100">{annualDiscount ? 'Estimated Annual Payable' : 'Estimated Quarterly Payable'}</div>
                <div className="mt-1 text-4xl font-black">
                  ₹{(annualDiscount ? breakdown.annualTotal : breakdown.quarterlyTotal).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              <Link
                to={`/demo-school/admissions?class=${encodeURIComponent(selectedClass.name)}`}
                className="block w-full rounded-full bg-amber-400 py-3 text-center text-xs font-extrabold text-slate-900 hover:bg-amber-300 transition"
              >
                Apply Now with This Plan
              </Link>
              <Link
                to="/login"
                className="block w-full rounded-full border border-white/25 py-3 text-center text-xs font-bold text-white hover:bg-white/10 transition"
              >
                Existing Parent? Pay Online via UPI/Card
              </Link>
            </div>
          </div>
        </div>

        {/* Full Grade Table */}
        <div className="mt-12 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
            <h2 className="text-base font-black text-slate-900">Complete Grade-Wise Quarterly Fee Matrix</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/70 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Program</th>
                  <th className="px-6 py-3">Age Group</th>
                  <th className="px-6 py-3">Schedule</th>
                  <th className="px-6 py-3 text-right">Tuition Fee</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {CLASS_PROGRAMS.map((c) => (
                  <tr key={c.slug} className="hover:bg-amber-50/30 transition">
                    <td className="px-6 py-4 font-bold text-slate-900">{c.name}</td>
                    <td className="px-6 py-4 text-slate-600">{c.ageGroup}</td>
                    <td className="px-6 py-4 text-xs text-slate-500">{c.schedule}</td>
                    <td className="px-6 py-4 text-right font-mono font-bold text-teal-800">₹{c.quarterlyFee.toLocaleString('en-IN')}</td>
                    <td className="px-6 py-4 text-right">
                      <Link to={`/demo-school/classes/${c.slug}`} className="text-xs font-extrabold text-teal-700 hover:underline">
                        View Curriculum →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <PrintPreviewModal
        open={printOpen}
        title="2026–27 Official Tuition & Facilities Estimate"
        subtitle={`Selected Plan: ${selectedClass.name} • ${annualDiscount ? 'Annual Payment Mode (8% off)' : 'Quarterly Payment Mode'}`}
        onClose={() => setPrintOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 text-left">
                <th className="py-2">Grade / Program</th>
                <th className="py-2">Age Group</th>
                <th className="py-2 text-right">Tuition / Qtr</th>
                <th className="py-2 text-right">Lab & Kit</th>
                <th className="py-2 text-right">Base Total / Qtr</th>
              </tr>
            </thead>
            <tbody>
              {feeRows.map((r) => (
                <tr key={r.Program} className="border-b border-slate-200">
                  <td className="py-2 font-bold">{r.Program}</td>
                  <td className="py-2">{r.AgeGroup}</td>
                  <td className="py-2 text-right font-mono">₹{r.QuarterlyTuitionINR.toLocaleString('en-IN')}</td>
                  <td className="py-2 text-right font-mono">₹{r.ActivityLabINR.toLocaleString('en-IN')}</td>
                  <td className="py-2 text-right font-mono font-bold">₹{r.QuarterlyBaseTotalINR.toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="rounded-xl bg-amber-50 p-3 border border-amber-200">
            <strong>Custom Estimate Summary ({selectedClass.name}):</strong>{' '}
            ₹{(annualDiscount ? breakdown.annualTotal : breakdown.quarterlyTotal).toLocaleString('en-IN')}{' '}
            ({annualDiscount ? 'Annual w/ 8% discount' : 'Quarterly'})
          </div>
        </div>
      </PrintPreviewModal>

      <DownloadPreviewModal
        open={downloadOpen}
        baseFilename="horizon-academy-fee-structure"
        columns={['Program', 'Category', 'AgeGroup', 'QuarterlyTuitionINR', 'ActivityLabINR', 'QuarterlyBaseTotalINR']}
        rows={feeRows}
        onClose={() => setDownloadOpen(false)}
      />
    </div>
  );
}

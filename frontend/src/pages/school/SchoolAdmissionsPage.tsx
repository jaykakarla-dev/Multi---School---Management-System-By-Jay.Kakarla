import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, Send } from 'lucide-react';
import { CLASS_PROGRAMS } from './schoolData';

export function SchoolAdmissionsPage() {
  const [params] = useSearchParams();
  const initialClass = params.get('class') || CLASS_PROGRAMS[0].name;

  const [form, setForm] = useState({
    applicantName: '',
    parentName: '',
    parentEmail: '',
    parentPhone: '',
    targetClass: initialClass,
    previousSchool: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{ applicationNo: string; status: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/v1/public/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Unable to submit application');
      } else {
        setReceipt({ applicationNo: json.applicationNo, status: json.status || 'SUBMITTED' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error submitting admissions form');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12">
      <section className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 sm:p-10 shadow-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
            <ClipboardCheck className="h-3.5 w-3.5" /> 2026–27 Admissions Open
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-black text-slate-900">Apply Online or Book a Campus Tour</h1>
          <p className="mt-2 text-slate-600">
            Every application is saved directly inside the Multi-School ERP Admissions pipeline and issues an instant reference number.
          </p>

          {receipt ? (
            <div className="mt-8 rounded-3xl border-2 border-emerald-200 bg-emerald-50 p-8 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h2 className="mt-3 text-2xl font-black text-slate-900">Application Received!</h2>
              <p className="mt-2 text-sm text-slate-700">
                Reference No: <strong className="font-mono text-teal-800">{receipt.applicationNo}</strong> • Status:{' '}
                <strong className="uppercase">{receipt.status}</strong>
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setReceipt(null);
                    setForm({ ...form, applicantName: '', parentName: '', parentEmail: '', parentPhone: '', notes: '' });
                  }}
                  className="rounded-full bg-[#0D6E7D] px-6 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700"
                >
                  Submit Another Child
                </button>
                <Link
                  to="/login"
                  className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                >
                  Inspect in ERP Admin Portal
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 grid sm:grid-cols-2 gap-5">
              {error && (
                <div className="sm:col-span-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700">Child Full Name *</label>
                <input
                  required
                  value={form.applicantName}
                  onChange={(e) => setForm({ ...form, applicantName: e.target.value })}
                  placeholder="Aarav Mehta"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Target Program / Class *</label>
                <SearchableSelect
                  value={form.targetClass}
                  onChange={(e) => setForm({ ...form, targetClass: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                >
                  {CLASS_PROGRAMS.map((c) => (
                    <option key={c.slug} value={c.name}>
                      {c.name} ({c.ageGroup})
                    </option>
                  ))}
                </SearchableSelect>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Parent / Guardian Name *</label>
                <input
                  required
                  value={form.parentName}
                  onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                  placeholder="Priya Mehta"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Parent Email *</label>
                <input
                  type="email"
                  required
                  value={form.parentEmail}
                  onChange={(e) => setForm({ ...form, parentEmail: e.target.value })}
                  placeholder="priya@example.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Mobile / WhatsApp Number *</label>
                <input
                  required
                  value={form.parentPhone}
                  onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Previous School (if any)</label>
                <input
                  value={form.previousSchool}
                  onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                  placeholder="Sunshine Preschool"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700">Notes or Preferred Campus Tour Slot</label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Share preferred visit date, medical/diet notes, or bus stop..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-8 py-3 text-sm font-extrabold text-slate-900 shadow hover:bg-amber-300 disabled:opacity-60 transition"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? 'Submitting...' : 'Submit Admission Application'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Mail, MapPin, Phone, Send } from 'lucide-react';

export function SchoolContactPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: params.get('subject') || (params.get('teacher') ? 'Consultation with ' + params.get('teacher') : 'Campus Tour & Admissions Inquiry'),
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentTicket, setSentTicket] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/v1/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not send inquiry');
      } else {
        setSentTicket(json.ticketNo || `INQ-${json.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error sending inquiry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="py-12">
      <section className="mx-auto school-site-width px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 rounded-3xl bg-[#0D6E7D] p-8 text-white shadow-xl flex flex-col justify-between">
            <div>
              <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-900">
                Contact Our Campus
              </span>
              <h1 className="mt-4 text-3xl font-black">Visit or Message Horizon Academy</h1>
              <p className="mt-3 text-sm text-teal-100 leading-relaxed">
                Questions about Play Group admissions, school bus routes, or an ERP walk-through? Our team responds promptly via SMTP email and phone.
              </p>

              <div className="mt-8 space-y-5 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Main Green Campus</div>
                    <div className="text-teal-100 text-xs">42 Knowledge Park Boulevard, Innovation District, Bengaluru 560102</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Admissions & Transport Desk</div>
                    <div className="text-teal-100 text-xs">+91 800-123-4567 (Mon – Sat, 08:30 AM – 04:30 PM)</div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Official Campus Email</div>
                    <div className="text-teal-100 text-xs">admissions@horizonacademy.edu</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 overflow-hidden rounded-2xl border border-white/15">
              <img src="/images/campus-building.jpg" alt="Horizon Academy Entrance" className="h-44 w-full object-cover" />
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-black text-slate-900">Send a Direct Message</h2>
            <p className="mt-1 text-xs text-slate-500">Logged directly to `contact_inquiries` in MariaDB & triggers an ERP SMTP notification.</p>

            {sentTicket ? (
              <div className="mt-8 rounded-3xl border-2 border-emerald-200 bg-emerald-50 p-8 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h3 className="mt-3 text-xl font-black text-slate-900">Inquiry Sent Successfully!</h3>
                <p className="mt-2 text-sm text-slate-700">
                  Ticket Number: <strong className="font-mono text-teal-800">{sentTicket}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSentTicket('');
                    setForm({ ...form, fullName: '', email: '', phone: '', message: '' });
                  }}
                  className="mt-5 rounded-full bg-[#0D6E7D] px-6 py-2.5 text-xs font-extrabold text-white"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 grid sm:grid-cols-2 gap-5">
                {error && (
                  <div className="sm:col-span-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700">Your Full Name *</label>
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Rohan Kapoor"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="rohan@example.com"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Phone Number</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 00000"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Subject *</label>
                  <input
                    required
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">Message *</label>
                  <textarea
                    rows={4}
                    required
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Tell us about your child's age, desired campus visit day, or question..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-teal-600 focus:outline-hidden"
                  />
                </div>

                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-8 py-3 text-sm font-extrabold text-slate-900 shadow hover:bg-amber-300 disabled:opacity-60 transition"
                  >
                    <Send className="h-4 w-4" />
                    <span>{submitting ? 'Sending...' : 'Send Inquiry'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

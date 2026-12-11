import { useCallback, useEffect, useState } from 'react';

interface Inquiry {
  id: string; createdAt: string; fullName: string; brandName: string; email: string;
  whatsappNumber: string; country: string; timezone: string; projectType: string;
  budgetRange: string; deliveryTimeline: string; projectDescription: string;
  requiredServices: string[]; garmentTypes: string[]; referenceLinks: string; preferredContact: string;
  attachments: { filename: string; name: string; size: number }[];
}

export function InquiryInbox() {
  const [briefs, setBriefs] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/admin/inquiries', { cache: 'no-store' });
      if (!response.ok) throw new Error(response.status === 401 ? 'Please sign in again to view project briefs.' : 'Could not load project briefs.');
      setBriefs(await response.json());
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not load project briefs.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return <section className="space-y-5" aria-label="Project brief inbox">
    <div className="flex items-center justify-between gap-4"><h2 className="text-2xl font-bold">Project Briefs</h2><button className="outline-link" onClick={() => void reload()} disabled={loading}>Refresh inbox</button></div>
    {loading && <p role="status">Loading project briefs…</p>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {!loading && !error && !briefs.length && <p>No project briefs yet. New submissions and attachments will appear here.</p>}
    {briefs.map(brief => <article key={brief.id} className="rounded-2xl border border-white/15 bg-[#0b1721] p-5 sm:p-7 space-y-5">
      <div><h3 className="text-xl font-bold">{brief.brandName}</h3><p>{brief.fullName} · <time dateTime={brief.createdAt}>{new Date(brief.createdAt).toLocaleString()}</time></p><p className="break-all text-sm text-white/60">Reference: {brief.id}</p></div>
      <dl className="grid sm:grid-cols-2 gap-4 text-sm">{[
        ['Email', brief.email], ['Phone / WhatsApp', brief.whatsappNumber], ['Country / time zone', [brief.country, brief.timezone].filter(Boolean).join(' / ')],
        ['Project type', brief.projectType], ['Budget', brief.budgetRange], ['Timeline', brief.deliveryTimeline],
        ['Preferred contact', brief.preferredContact], ['Design services', brief.requiredServices.join(', ')], ['Garments', brief.garmentTypes.join(', ')],
      ].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-white/60">{label}</dt><dd className="break-words">{value}</dd></div>)}</dl>
      <p className="whitespace-pre-wrap break-words">{brief.projectDescription}</p>
      {brief.referenceLinks && <div><h4 className="font-semibold">Reference links</h4><p className="whitespace-pre-wrap break-all">{brief.referenceLinks}</p></div>}
      {!!brief.attachments.length && <div><h4 className="font-semibold mb-2">Attachments</h4><ul className="space-y-2">{brief.attachments.map(file => <li key={file.filename}><a className="underline break-all" href={`/api/admin/inquiries/${brief.id}/files/${file.filename}`}>{file.name}</a> <span className="text-sm text-white/60">({Math.ceil(file.size / 1024)} KB)</span></li>)}</ul></div>}
      <a className="outline-link" href={`mailto:${encodeURIComponent(brief.email)}?subject=${encodeURIComponent(`Your project brief — ${brief.brandName} [${brief.id}]`)}`}>Reply by email</a>
    </article>)}
  </section>;
}

import { ArrowRight, BookOpenCheck, CalendarDays, ChartNoAxesCombined, ClipboardCheck, UsersRound } from "lucide-react";

const overview = [
  { label: "Active groups", value: "24", note: "Across 3 thesis batches", icon: UsersRound },
  { label: "Tasks to review", value: "08", note: "4 due for feedback today", icon: ClipboardCheck },
  { label: "Average progress", value: "68%", note: "+6% from last month", icon: ChartNoAxesCombined },
];

export default function Home() {
  return (
    <main className="min-h-screen md:grid md:grid-cols-[248px_1fr]">
      <aside className="hidden border-r border-slate-200 bg-white p-6 md:flex md:flex-col">
        <a href="#home" className="flex items-center gap-3 text-lg font-bold tracking-tight"><span className="grid size-10 place-items-center rounded-xl bg-blue-700 text-white"><BookOpenCheck size={21} /></span>ThesisHub</a>
        <p className="mb-3 mt-10 text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Workspace</p>
        <nav aria-label="Main navigation" className="space-y-1 text-sm">
          <a className="block rounded-lg bg-blue-50 px-3 py-2.5 font-semibold text-blue-800" href="#overview">Overview</a>
          <a className="block rounded-lg px-3 py-2.5 text-slate-600 hover:bg-slate-50" href="#groups">Groups</a>
          <a className="block rounded-lg px-3 py-2.5 text-slate-600 hover:bg-slate-50" href="#tasks">Tasks & reviews</a>
          <a className="block rounded-lg px-3 py-2.5 text-slate-600 hover:bg-slate-50" href="#sessions">Thesis portals</a>
        </nav>
        <div className="mt-auto rounded-xl bg-slate-50 p-4"><p className="text-sm font-semibold">Department workspace</p><p className="mt-1 text-xs text-slate-500">Your thesis activity in one place.</p></div>
      </aside>

      <section id="overview" className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 md:px-10 md:py-10">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 md:hidden"><span className="grid size-9 place-items-center rounded-lg bg-blue-700 text-white"><BookOpenCheck size={19} /></span><span className="font-bold">ThesisHub</span></div>
          <div className="hidden md:block"><p className="text-sm text-slate-500">Computer Science Department</p><h1 className="mt-1 text-2xl font-bold tracking-tight">Overview</h1></div>
          <div className="ml-auto flex items-center gap-3"><button aria-label="Notifications" className="grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600"><CalendarDays size={18} /></button><div className="grid size-10 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">SA</div></div>
        </header>
        <div className="mt-8 md:hidden"><p className="text-sm text-slate-500">Computer Science Department</p><h1 className="mt-1 text-2xl font-bold tracking-tight">Overview</h1></div>

        <section className="mt-8 rounded-2xl bg-gradient-to-r from-blue-800 to-indigo-700 p-6 text-white sm:p-8">
          <p className="text-sm font-medium text-blue-100">Current thesis portal</p><div className="mt-2 flex flex-wrap items-end justify-between gap-5"><div><h2 className="text-xl font-bold sm:text-2xl">Fall 2026 Thesis Projects</h2><p className="mt-2 text-sm text-blue-100">Keep track of supervision, milestones and feedback.</p></div><a href="#portal" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-blue-800">Open portal <ArrowRight size={16} /></a></div>
        </section>

        <section aria-label="Department summary" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{overview.map(({ label, value, note, icon: Icon }) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500">{label}</p><Icon size={19} className="text-blue-700" /></div><p className="mt-4 text-3xl font-bold tracking-tight">{value}</p><p className="mt-1 text-sm text-slate-500">{note}</p></article>)}</section>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Upcoming milestones</h2><p className="mt-1 text-sm text-slate-500">The next deadlines across your groups</p></div><a href="#tasks" className="text-sm font-semibold text-blue-700">View tasks <ArrowRight size={15} className="ml-1 inline" /></a></div><div className="mt-5 divide-y divide-slate-100"><Milestone title="Literature review submission" group="Group 07 · Research on accessible learning" date="Dec 18" status="Due in 6 days" /><Milestone title="Methodology feedback" group="Group 12 · Smart campus navigation" date="Dec 21" status="In review" /></div></section>
        <p className="mt-8 text-center text-xs text-slate-400">ThesisHub · Department thesis management</p>
      </section>
    </main>
  );
}

function Milestone({ title, group, date, status }: { title: string; group: string; date: string; status: string }) {
  return <article className="flex items-center gap-4 py-4"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><CalendarDays size={18} /></div><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold">{title}</h3><p className="mt-1 truncate text-xs text-slate-500">{group}</p></div><div className="text-right"><p className="text-sm font-semibold">{date}</p><p className="mt-1 text-xs text-slate-500">{status}</p></div></article>;
}

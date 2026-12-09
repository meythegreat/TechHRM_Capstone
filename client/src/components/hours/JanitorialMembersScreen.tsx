import { useEffect, useState } from 'react';
import axios from 'axios';
import { AlertCircle, UserPlus } from 'lucide-react';
import {
  janitorialGroupService,
  type JanitorialGroup,
  type JanitorialMemberRequest,
  type JanitorialStudent,
} from '../../services/janitorialGroupService';

const apiError = (error: unknown, fallback: string) => {
  if (!axios.isAxiosError(error)) return fallback;
  const message = error.response?.data?.message;
  return typeof message === 'string' && message.trim() !== '' ? message : fallback;
};

export function JanitorialMembersScreen() {
  const [groups, setGroups] = useState<JanitorialGroup[]>([]);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [memberChoices, setMemberChoices] = useState<JanitorialStudent[]>([]);
  const [memberRequests, setMemberRequests] = useState<JanitorialMemberRequest[]>([]);
  const [memberNotice, setMemberNotice] = useState('');
  const [memberError, setMemberError] = useState(false);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [requestingMemberId, setRequestingMemberId] = useState<number | null>(null);

  const reload = async () => {
    const [userRes, rows, memberRows] = await Promise.all([
      axios.get('/api/user'),
      janitorialGroupService.list(),
      janitorialGroupService.memberRequests(),
    ]);
    const userId = Number(userRes.data?.id);
    const mine = rows.filter((group) => group.supervisor?.id === userId);
    setGroups(mine);
    setMemberRequests(memberRows);
    setGroupId((current) => current ?? mine[0]?.id ?? null);
    if (mine.length === 0) {
      setError('You are not assigned as a janitorial group supervisor.');
    }
  };

  useEffect(() => {
    let cancelled = false;
    reload()
      .catch((err) => {
        if (!cancelled) setError(apiError(err, 'Could not load your janitorial groups.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = groups.find((group) => group.id === groupId) ?? groups[0] ?? null;

  if (loading) {
    return (
      <div className="h-64 animate-pulse rounded-[1.75rem] bg-slate-200/80" aria-busy="true" />
    );
  }

  if (!selected) {
    return (
      <div className="flex items-center gap-3 rounded-[1.75rem] border border-slate-200/90 bg-white px-6 py-5 shadow-sm">
        <AlertCircle className="h-5 w-5 text-slate-500" />
        <p className="text-sm font-bold text-slate-700">{error || 'You are not assigned as a janitorial group supervisor.'}</p>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-[1.75rem] border border-slate-200/90 bg-white shadow-sm">
      <div className="bg-slate-950 px-6 py-5 text-white">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-black tracking-tight text-white">Janitorial members</h2>
              <p className="mt-1 max-w-2xl text-xs font-medium leading-relaxed text-slate-300">
                Search for a working student and request them for {selected.area}. They join only after the WSPO coordinator approves it. A group can have up to 6 members.
              </p>
            </div>
          </div>
          {groups.length > 1 && (
            <select
              value={selected.id}
              onChange={(event) => setGroupId(Number(event.target.value))}
              aria-label="Select janitorial group"
              className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-3 py-2.5 text-sm font-bold text-white outline-none sm:max-w-xs"
            >
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.area} · {group.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <div className="space-y-4 p-6">
        <p className="text-xs font-semibold text-slate-600">
          Current members ({selected.member_count}/6): {selected.members.map((member) => member.name).join(', ') || 'None yet'}
        </p>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={async (event) => {
            event.preventDefault();
            const query = memberQuery.trim();
            if (query.length < 2) {
              setMemberError(true);
              setMemberNotice('Type at least 2 letters of the student name or ID.');
              return;
            }
            setSearchingMembers(true);
            setMemberNotice('');
            try {
              setMemberChoices(await janitorialGroupService.memberCandidates(query));
              setMemberError(false);
            } catch (err) {
              setMemberError(true);
              setMemberNotice(apiError(err, 'Could not search students.'));
            } finally {
              setSearchingMembers(false);
            }
          }}
        >
          <input
            value={memberQuery}
            onChange={(event) => setMemberQuery(event.target.value)}
            placeholder="Name, ID number, or department"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-blue-600 focus:bg-white"
          />
          <button
            type="submit"
            disabled={searchingMembers}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white disabled:opacity-45"
          >
            {searchingMembers ? 'Searching…' : 'Search'}
          </button>
        </form>
        {memberChoices.length > 0 && (
          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-slate-200 p-2">
            {memberChoices.map((student) => (
              <li key={student.id} className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2">
                <span className="text-xs font-bold text-slate-800">
                  {[student.name, student.assigned_office, student.student_id_number].filter(Boolean).join(' · ')}
                </span>
                <button
                  type="button"
                  disabled={requestingMemberId === student.id || selected.member_count >= 6}
                  onClick={async () => {
                    setRequestingMemberId(student.id);
                    setMemberNotice('');
                    try {
                      const res = await janitorialGroupService.requestMember(selected.id, student.id);
                      setMemberError(false);
                      setMemberNotice(res.message);
                      setMemberRequests(await janitorialGroupService.memberRequests());
                      setMemberChoices((current) => current.filter((row) => row.id !== student.id));
                      await reload();
                    } catch (err) {
                      setMemberError(true);
                      setMemberNotice(apiError(err, 'Could not send the member request.'));
                    } finally {
                      setRequestingMemberId(null);
                    }
                  }}
                  className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white disabled:opacity-45"
                >
                  {requestingMemberId === student.id ? 'Sending…' : 'Request'}
                </button>
              </li>
            ))}
          </ul>
        )}
        {memberNotice && (
          <p className={`rounded-xl border px-3 py-2 text-xs font-bold ${memberError ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {memberNotice}
          </p>
        )}
        {memberRequests.filter((row) => row.group_id === selected.id).length > 0 && (
          <ul className="space-y-2">
            {memberRequests.filter((row) => row.group_id === selected.id).map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                <span>{row.student?.name || 'Student'} · {row.area}</span>
                <span className="font-extrabold uppercase tracking-wider text-slate-500">{row.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

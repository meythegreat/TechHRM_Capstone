import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import Toast from './Toast';
import CoverageHoldNotice from './CoverageHoldNotice';
import { secretaryCoverageLocked } from '../utils/coverageHold';
import UserAvatar from './UserAvatar';
import { REALTIME_EVENT } from '../utils/realtime';
import { bindPopup } from '../utils/popupDismiss';
import {
    Calendar,
    Clock,
    CheckCircle2,
    AlertCircle,
    User,
    Check,
    FileBox,
    ShieldCheck,
    Printer,
    CalendarRange,
    Eye,
    X,
    PenLine,
    Plus,
    Search,
    Trash2,
    ChevronLeft,
    ChevronRight,
    Sparkles,
} from 'lucide-react';
import TimesheetPrintView from './TimesheetPrintView';
import HolidayManager, { type Holiday } from './HolidayManager';
import { CleaningProofPhotos } from './CleaningProofPhotos';
import { formatYearLevel, homeDepartment } from '../utils/studentAssignment';
import { HourLimitApprovalsPanel } from './hours/HourLimitApprovalsPanel';
import ManualAttendanceRequestsPanel from './ManualAttendanceRequestsPanel';
import ClassClockInRequestsPanel from './ClassClockInRequestsPanel';
import FeatureSection from './FeatureSection';

const padMonth = (n: number) => String(n).padStart(2, '0');
const localIsoDate = (date = new Date()) =>
    `${date.getFullYear()}-${padMonth(date.getMonth() + 1)}-${padMonth(date.getDate())}`;
const shiftIsoDate = (iso: string, days: number) => {
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(year, (month || 1) - 1, day || 1);
    date.setDate(date.getDate() + days);
    return localIsoDate(date);
};
const formatFilterDate = (iso: string) => {
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, (month || 1) - 1, day || 1).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};
const currentYearMonth = () => {
    const today = new Date();
    return `${today.getFullYear()}-${padMonth(today.getMonth() + 1)}`;
};
const monthBounds = (yearMonth: string) => {
    const [year, month] = yearMonth.split('-').map(Number);
    const start = `${yearMonth}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const end = `${yearMonth}-${padMonth(lastDay)}`;
    return { start, end };
};
const newShiftKey = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

interface ManualShiftDraft {
    key: string;
    date: string;
    timeIn: string;
    timeOut: string;
}

const blankManualShift = (date: string): ManualShiftDraft => ({
    key: newShiftKey(),
    date,
    timeIn: '',
    timeOut: '',
});

interface AttendanceRecord {
    id: number;
    time_in: string;
    time_out: string | null;
    rendered_hours: number | string | null;
    work_type: string | null;
    attendance_type?: string | null;
    task_description: string | null;
    status: string;
    check_in_method?: 'passcode' | 'qr' | null;
    rendered_hour_event_id?: number | null;
    activity_hours?: number | string | null;
    janitorial_group_id?: number | null;
    janitorial_area?: string | null;
    cleaning_before_path?: string | null;
    cleaning_after_path?: string | null;
    cleaning_before_captured_at?: string | null;
    cleaning_after_captured_at?: string | null;
    user: {
        id?: number;
        name: string;
        profile_picture?: string | null;
        profile?: {
            assigned_office?: string;
            student_id_number?: string;
            course?: string | null;
            year_level?: string | number | null;
        } | null;
        deleted_at?: string | null;
    } | null;
    account_deleted?: boolean;
}

interface StudentOption {
    id: number;
    name: string;
    profile_picture?: string | null;
    profile?: {
        assigned_office?: string | null;
        organization_officer?: boolean;
        officer_position?: string | null;
        student_id_number?: string | null;
        course?: string | null;
        year_level?: string | number | null;
    } | null;
}

interface StudentDtrLog {
    id: number;
    time_in: string;
    time_out: string | null;
    rendered_hours?: number | string | null;
    computed_hours?: number | string | null;
    work_type: string | null;
    attendance_type?: string | null;
    check_in_method?: 'passcode' | 'qr' | null;
    task_description: string | null;
    status?: string | null;
}

interface PendingDate {
    date: string;
    count: number;
}

interface AttendanceMonitorProps {
    userRole?: string | null;
}

const isWspoOffice = (office?: string | null) => {
    const key = (office || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return (
        key === 'wspo' ||
        key === 'workingstudentsprogramoffice' ||
        key === 'workstudentprogramorganization' ||
        key === 'wspooffice'
    );
};

const AttendanceMonitor = ({ userRole }: AttendanceMonitorProps) => {
    const canApprove = userRole === 'Supervisor';
    const canApproveWspoStudents = userRole === 'WSPO Staff';
    const canViewStudentDtr =
        userRole === 'Supervisor' || userRole === 'WSPO Staff' || userRole === 'Super Admin';
    const canManageHolidays = userRole === 'WSPO Staff' || userRole === 'Super Admin';

    const [records, setRecords] = useState<AttendanceRecord[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filterDate, setFilterDate] = useState<string>(localIsoDate());
    const [pendingDates, setPendingDates] = useState<PendingDate[]>([]);
    const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(
        null
    );

    const [students, setStudents] = useState<StudentOption[]>([]);
    const [studentSearch, setStudentSearch] = useState('');
    const [selectedStudentId, setSelectedStudentId] = useState<string>('');
    const [dtrMonth, setDtrMonth] = useState(currentYearMonth());
    const [dtrHistory, setDtrHistory] = useState<StudentDtrLog[]>([]);
    const [dtrPenaltyHours, setDtrPenaltyHours] = useState(0);
    const [dtrStudentName, setDtrStudentName] = useState('');
    const [dtrAccountDeleted, setDtrAccountDeleted] = useState(false);
    const [dtrProfile, setDtrProfile] = useState({
        student_id_number: '',
        course: '',
        year_level: '',
        assigned_office: '',
        duty_type: '',
        supervisors: [] as string[],
    });

    const [dtrLoading, setDtrLoading] = useState(false);
    const [dtrPreviewOpen, setDtrPreviewOpen] = useState(false);
    const [holidays, setHolidays] = useState<Holiday[]>([]);
    const [dtrReloadKey, setDtrReloadKey] = useState(0);

    // Manual Edit State
    const [manualShifts, setManualShifts] = useState<ManualShiftDraft[]>(() => [
        blankManualShift(filterDate),
    ]);
    const [manualNote, setManualNote] = useState('');
    const [manualEditingId, setManualEditingId] = useState<number | null>(null);
    const [manualSaving, setManualSaving] = useState(false);
    const [selectedDtrIds, setSelectedDtrIds] = useState<number[]>([]);
    const [deleteTargets, setDeleteTargets] = useState<number[] | null>(null);
    const [deleteRemark, setDeleteRemark] = useState('');
    const [deleteSaving, setDeleteSaving] = useState(false);

    const { start: dtrStart, end: dtrEnd } = monthBounds(dtrMonth);

    const [coverageHold, setCoverageHold] = useState(secretaryCoverageLocked);

    const fetchAttendance = useCallback((date: string) => {
        if (secretaryCoverageLocked()) {
            setCoverageHold(true);
            setIsLoading(false);
            return Promise.resolve();
        }
        setCoverageHold(false);
        return axios
            .get(`/api/attendance?date=${date}`)
            .then((response) => {
                setRecords(response.data);
            })
            .catch((error) => {
                if (secretaryCoverageLocked()) {
                    setCoverageHold(true);
                    return;
                }
                console.error('Failed to fetch attendance records', error);
                setToastMsg({ text: 'Failed to load attendance records.', type: 'error' });
            })
            .finally(() => {
                setIsLoading(false);
            });
    }, []);

    const fetchPendingDates = useCallback(() => {
        if (secretaryCoverageLocked()) return Promise.resolve();
        return axios
            .get('/api/attendance/pending-dates')
            .then((response) => {
                const dates = Array.isArray(response.data) ? response.data : [];
                setPendingDates(
                    dates.filter((item: PendingDate) => item?.date && Number(item.count) > 0)
                );
            })
            .catch((error) => {
                console.error('Failed to load pending attendance dates', error);
            });
    }, []);

    useEffect(() => {
        fetchAttendance(filterDate);
        const refresh = () => fetchAttendance(filterDate);
        const interval = setInterval(refresh, 5000);
        window.addEventListener(REALTIME_EVENT, refresh);
        return () => {
            clearInterval(interval);
            window.removeEventListener(REALTIME_EVENT, refresh);
        };
    }, [filterDate, fetchAttendance]);

    useEffect(() => {
        fetchPendingDates();
    }, [fetchPendingDates]);

    const loadHolidays = useCallback(() => {
        if (!canViewStudentDtr || canManageHolidays) return Promise.resolve([] as Holiday[]);
        return axios
            .get('/api/holidays')
            .then((response) => {
                const rows = Array.isArray(response.data) ? (response.data as Holiday[]) : [];
                setHolidays(rows);
                return rows;
            })
            .catch((error) => {
                console.error('Failed to load holidays', error);
                return [] as Holiday[];
            });
    }, [canViewStudentDtr, canManageHolidays]);

    useEffect(() => {
        loadHolidays();
    }, [loadHolidays]);

    useEffect(() => {
        if (!canViewStudentDtr) return;
        const loadStudents = () => {
            if (secretaryCoverageLocked()) return;
            axios
                .get('/api/personnel')
                .then((response) => {
                    const list = Array.isArray(response.data) ? response.data : [];
                    setStudents(list);
                })
                .catch((error) => {
                    console.error('Failed to load students for DTR', error);
                });
        };
        loadStudents();
        const interval = setInterval(loadStudents, 5000);
        window.addEventListener(REALTIME_EVENT, loadStudents);
        return () => {
            clearInterval(interval);
            window.removeEventListener(REALTIME_EVENT, loadStudents);
        };
    }, [canViewStudentDtr]);

    useEffect(() => {
        setDtrProfile((current) => ({ ...current, assigned_office: '' }));
        setManualEditingId(null);
        setManualShifts([blankManualShift(filterDate)]);
        setManualNote('');
        setSelectedDtrIds([]);
        setDeleteTargets(null);
        setDeleteRemark('');
    }, [selectedStudentId]);

    useEffect(() => {
        if (!canViewStudentDtr || !selectedStudentId) return;
        let cancelled = false;
        const loadStudentDtr = async () => {
            setDtrLoading(true);
            try {
                const response = await axios.get(`/api/attendance/student/${selectedStudentId}`, {
                    params: { start: dtrStart, end: dtrEnd },
                });
                if (cancelled) return;
                const payload = response.data;
                const student = payload.student;
                setDtrHistory(Array.isArray(payload.history) ? payload.history : []);
                setDtrPenaltyHours(Number(payload.duty_deduction_hours || 0));
                setDtrStudentName(student?.name || 'Student');
                setDtrAccountDeleted(Boolean(student?.account_deleted));
                setDtrProfile({
                    student_id_number: student?.profile?.student_id_number || 'Not Assigned',
                    course: student?.profile?.course || 'Not Assigned',
                    year_level:
                        student?.profile?.year_level != null
                            ? String(student.profile.year_level)
                            : 'N/A',
                    assigned_office:
                        student?.profile?.assignment_label ||
                        student?.profile?.assigned_office ||
                        'Unassigned',
                    duty_type: student?.profile?.duty_type || '',
                    supervisors: Array.isArray(student?.department_supervisors)
                        ? student.department_supervisors
                        : [],
                });
            } catch (error) {
                if (cancelled) return;
                console.error('Failed to load student DTR', error);
                setToastMsg({ text: 'Failed to load student DTR.', type: 'error' });
            } finally {
                if (!cancelled) setDtrLoading(false);
            }
        };
        loadStudentDtr();
        return () => {
            cancelled = true;
        };
    }, [canViewStudentDtr, selectedStudentId, dtrStart, dtrEnd, dtrReloadKey]);

    useEffect(() => {
        const ids = new Set(dtrHistory.map((log) => log.id));
        setSelectedDtrIds((current) => {
            const next = current.filter((id) => ids.has(id));
            return next.length === current.length ? current : next;
        });
    }, [dtrHistory]);

    const handleDecision = async (id: number, status: 'accepted' | 'rejected') => {
        try {
            await axios.patch(`/api/attendance/${id}/approve`, { status });
            setToastMsg({
                text:
                    status === 'accepted'
                        ? 'Hours approved by supervisor.'
                        : 'Hours rejected by supervisor.',
                type: 'success',
            });
            setIsLoading(true);
            fetchAttendance(filterDate);
            fetchPendingDates();
            setDtrReloadKey((key) => key + 1);
        } catch (error) {
            console.error(error);
            const message = axios.isAxiosError(error) ? error.response?.data?.message : null;
            setToastMsg({ text: message || 'Failed to update the timesheet.', type: 'error' });
        }
    };

    const formatTime = (timeString: string | null) => {
        if (!timeString) return '--:--';
        return new Date(timeString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const formatHours = (hours: number | string | null | undefined) => {
        if (!hours) return '0.00';
        return Number(hours).toFixed(2);
    };

    const clockValue = (value: string) => {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        return `${padMonth(date.getHours())}:${padMonth(date.getMinutes())}`;
    };

    const dateValue = (value: string) => {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        return `${date.getFullYear()}-${padMonth(date.getMonth() + 1)}-${padMonth(date.getDate())}`;
    };

    const resetManualForm = () => {
        setManualEditingId(null);
        setManualShifts([blankManualShift(filterDate)]);
        setManualNote('');
    };

    const beginManualEdit = (log: StudentDtrLog) => {
        setManualEditingId(log.id);
        setManualShifts([
            {
                key: `edit-${log.id}`,
                date: log.time_in ? dateValue(log.time_in) : filterDate,
                timeIn: log.time_in ? clockValue(log.time_in) : '',
                timeOut: log.time_out ? clockValue(log.time_out) : '',
            },
        ]);
        setManualNote(log.task_description || '');
        document
            .getElementById('manual-dtr-form')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    const updateManualShift = (key: string, patch: Partial<ManualShiftDraft>) => {
        setManualShifts((current) =>
            current.map((shift) => (shift.key === key ? { ...shift, ...patch } : shift))
        );
    };

    const addManualShift = () => {
        setManualShifts((current) => {
            if (current.length >= 10) return current;
            const last = current[current.length - 1];
            return [...current, blankManualShift(last?.date || filterDate)];
        });
    };

    const canEditDtr = canApprove || canApproveWspoStudents;

    const saveManualTimes = async () => {
        if (!canEditDtr || !selectedStudentId) return;
        const incomplete = manualShifts.some(
            (shift) => !shift.date || !shift.timeIn || !shift.timeOut
        );
        if (manualShifts.length === 0 || incomplete) {
            setToastMsg({ text: 'Enter the date, time in, and time out for each shift.', type: 'error' });
            return;
        }

        setManualSaving(true);
        try {
            const response = manualEditingId
                ? await axios.patch(`/api/attendance/${manualEditingId}/times`, {
                      date: manualShifts[0].date,
                      time_in: manualShifts[0].timeIn,
                      time_out: manualShifts[0].timeOut,
                      task_description: manualNote,
                  })
                : await axios.post('/api/attendance/manual', {
                      user_id: Number(selectedStudentId),
                      shifts: manualShifts.map((shift) => ({
                          date: shift.date,
                          time_in: shift.timeIn,
                          time_out: shift.timeOut,
                      })),
                      task_description: manualNote,
                  });
            setToastMsg({
                text: response.data?.message || 'Times saved on the DTR.',
                type: 'success',
            });
            resetManualForm();
            setIsLoading(true);
            fetchAttendance(filterDate);
            fetchPendingDates();
            setDtrReloadKey((key) => key + 1);
        } catch (error) {
            const message = axios.isAxiosError(error) ? error.response?.data?.message : null;
            setToastMsg({ text: message || 'Failed to save the times.', type: 'error' });
        } finally {
            setManualSaving(false);
        }
    };

    const hoursFor = (log: StudentDtrLog) => Number(log.computed_hours || log.rendered_hours || 0);
    const shownHistory = selectedStudentId ? dtrHistory : [];
    const shownPenaltyHours = selectedStudentId ? dtrPenaltyHours : 0;
    const shownAccountDeleted = Boolean(selectedStudentId) && dtrAccountDeleted;
    const dtrTotalHours = shownHistory.reduce((sum, log) => sum + hoursFor(log), 0);
    const selectedHomeDepartment = homeDepartment(dtrProfile.course, dtrProfile.assigned_office);
    const selectedYearLabel = formatYearLevel(dtrProfile.year_level);
    const shownDtrIds = shownHistory.map((log) => log.id);
    const allShownSelected =
        shownDtrIds.length > 0 && shownDtrIds.every((id) => selectedDtrIds.includes(id));

    const toggleDtrSelection = (id: number) => {
        setSelectedDtrIds((current) =>
            current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
        );
    };

    const toggleAllShownDtr = () => {
        setSelectedDtrIds(allShownSelected ? [] : shownDtrIds);
    };

    const openDeleteDialog = (ids: number[]) => {
        const unique = [...new Set(ids)];
        if (unique.length === 0) return;
        setDeleteTargets(unique);
        setDeleteRemark('');
    };

    const confirmDeleteDtr = async () => {
        if (!canEditDtr || !deleteTargets || deleteTargets.length === 0) return;
        const remark = deleteRemark.trim();
        if (remark.length < 3) {
            setToastMsg({
                text: 'A remark is required. Explain why these hours are being removed, such as duty time used for class.',
                type: 'error',
            });
            return;
        }

        const ids = deleteTargets;
        setDeleteSaving(true);
        try {
            const response = await axios.delete('/api/attendance/manual', {
                data: { ids, remark },
            });
            setToastMsg({
                text: response.data?.message || 'DTR entries removed.',
                type: 'success',
            });
            if (manualEditingId && ids.includes(manualEditingId)) {
                resetManualForm();
            }
            setSelectedDtrIds((current) => current.filter((id) => !ids.includes(id)));
            setDeleteTargets(null);
            setDeleteRemark('');
            setIsLoading(true);
            fetchAttendance(filterDate);
            fetchPendingDates();
            setDtrReloadKey((key) => key + 1);
        } catch (error) {
            const message = axios.isAxiosError(error) ? error.response?.data?.message : null;
            setToastMsg({ text: message || 'Failed to remove the DTR entries.', type: 'error' });
        } finally {
            setDeleteSaving(false);
        }
    };

    const filteredStudents = useMemo(() => {
        const term = studentSearch.trim().toLowerCase();
        if (!term) return students;
        return students.filter((student) => {
            const home = homeDepartment(student.profile?.course, student.profile?.assigned_office);
            const haystack = [
                student.name,
                student.profile?.student_id_number,
                student.profile?.assigned_office,
                student.profile?.officer_position,
                student.profile?.course,
                student.profile?.year_level,
                home?.shortName,
                home?.fullName,
            ]
                .join(' ')
                .toLowerCase();
            return haystack.includes(term);
        });
    }, [students, studentSearch]);

    if (
        canViewStudentDtr &&
        filteredStudents.length > 0 &&
        !filteredStudents.some((student) => String(student.id) === selectedStudentId)
    ) {
        setSelectedStudentId(String(filteredStudents[0].id));
    }

    const openStudentDtr = (userId?: number, timeIn?: string, preview = true) => {
        if (!canViewStudentDtr || !userId) return;
        setSelectedStudentId(String(userId));
        if (timeIn) {
            const date = new Date(timeIn);
            if (!Number.isNaN(date.getTime())) {
                setDtrMonth(`${date.getFullYear()}-${padMonth(date.getMonth() + 1)}`);
            }
        }
        if (preview) {
            setDtrPreviewOpen(true);
        } else {
            document
                .getElementById('student-dtr-panel')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    // STRICT TYPESCRIPT VARIANTS
    const containerVariants: Variants = {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { staggerChildren: 0.04 } },
    };

    const rowVariants: Variants = {
        hidden: { opacity: 0, y: 8 },
        show: {
            opacity: 1,
            y: 0,
            transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
        },
    };

    const today = localIsoDate();
    const pendingOnDate = pendingDates.find((item) => item.date === filterDate) ?? null;
    const pendingTotal = pendingDates.reduce((sum, item) => sum + Number(item.count), 0);
    const earlierPending = pendingDates.find((item) => item.date < filterDate)?.date ?? null;
    const laterPending =
        [...pendingDates].reverse().find((item) => item.date > filterDate)?.date ?? null;
    const jumpPendingDate = earlierPending ?? laterPending;

    const goToDate = (date: string) => {
        if (!date || date === filterDate) return;
        setIsLoading(true);
        setFilterDate(date);
    };

    if (coverageHold) {
        return <CoverageHoldNotice />;
    }

    return (
        <>
            {canViewStudentDtr &&
                selectedStudentId &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div className="dtr-print-page hidden print:block" aria-hidden="true">
                        <TimesheetPrintView
                            fullName={dtrStudentName}
                            studentProfile={dtrProfile}
                            history={shownHistory}
                            totalHours={dtrTotalHours}
                            penaltyHours={shownPenaltyHours}
                            startDate={dtrStart}
                            endDate={dtrEnd}
                            holidays={holidays}
                        />
                    </div>,
                    document.body
                )}

            <div className="mx-auto max-w-7xl space-y-6 p-4 font-sans sm:p-8 print:hidden">
                {/* OBSIDIAN ATTENDANCE COMMAND HERO */}
                <motion.header
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className="relative overflow-hidden rounded-[2rem] border border-slate-800 bg-slate-950 p-5 text-white shadow-2xl shadow-slate-900/20 sm:p-6"
                >
                    <div
                        className="pointer-events-none absolute inset-0 opacity-20"
                        style={{
                            backgroundImage:
                                'radial-gradient(rgba(148,163,184,0.4) 1px, transparent 1px)',
                            backgroundSize: '20px 20px',
                        }}
                        aria-hidden="true"
                    />
                    <div
                        className={`pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full blur-3xl ${
                            pendingOnDate ? 'bg-amber-500/20' : 'bg-blue-600/25'
                        }`}
                        aria-hidden="true"
                    />
                    <div
                        className="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl"
                        aria-hidden="true"
                    />

                    <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-8">
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/25 bg-blue-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-blue-300">
                                    <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
                                    Timesheet Management
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-bold text-slate-300">
                                    <Sparkles className="h-3 w-3 text-indigo-300" />
                                    {formatFilterDate(filterDate)}
                                </span>
                            </div>
                            <h1 className="mt-3.5 text-3xl font-black tracking-tight text-white sm:text-4xl">
                                Attendance Monitor
                            </h1>
                            <p className="mt-2 text-sm font-medium leading-relaxed text-slate-300">
                                {canApprove
                                    ? 'See the working students in your department. Clock-outs are approved when the student clocks out. Enter or correct DTR times when a record needs a manual change.'
                                    : canApproveWspoStudents
                                      ? 'Review campus timesheets. Student clock-outs are approved immediately. Enter or correct hours for working students assigned to the WSPO office.'
                                      : 'Review daily timesheets and open the official monthly DTR for any working student to view or print.'}
                            </p>
                        </div>

                        {/* FROSTED ACTIVE DATE FILTER DECK */}
                        <div className="flex w-full shrink-0 flex-col rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-xl lg:w-[23rem]">
                            <div className="mb-2.5 flex items-center justify-between gap-3">
                                <label
                                    htmlFor="attendance-date-filter"
                                    className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400"
                                >
                                    Active Date Filter
                                </label>
                                {pendingOnDate ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-900/40 bg-amber-950 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
                                        {pendingOnDate.count} pending
                                    </span>
                                ) : pendingTotal > 0 ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-200">
                                        {pendingTotal} pending elsewhere
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                                        No pending
                                    </span>
                                )}
                            </div>

                            <div className="flex w-full items-center gap-2">
                                <button
                                    type="button"
                                    aria-label="Previous day"
                                    onClick={() => goToDate(shiftIsoDate(filterDate, -1))}
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <div className="group relative min-w-0 flex-1">
                                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                                        <Calendar
                                            className={`h-4 w-4 transition-colors ${
                                                pendingOnDate ? 'text-white' : 'text-blue-300'
                                            }`}
                                        />
                                    </div>
                                    <input
                                        id="attendance-date-filter"
                                        type="date"
                                        value={filterDate}
                                        max={today}
                                        onChange={(e) => {
                                            if (!e.target.value) return;
                                            goToDate(e.target.value);
                                        }}
                                        className={`block w-full cursor-pointer rounded-xl border bg-slate-950 py-2.5 pl-10 pr-3 text-sm font-bold text-white outline-none transition [color-scheme:dark] focus:ring-2 focus:ring-blue-400 [&::-webkit-datetime-edit]:text-white [&::-webkit-datetime-edit-day-field]:text-white [&::-webkit-datetime-edit-month-field]:text-white [&::-webkit-datetime-edit-year-field]:text-white ${
                                            pendingOnDate
                                                ? 'border-amber-300'
                                                : 'border-white/15'
                                        }`}
                                    />
                                </div>
                                <button
                                    type="button"
                                    aria-label="Next day"
                                    disabled={filterDate >= today}
                                    onClick={() => goToDate(shiftIsoDate(filterDate, 1))}
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white disabled:opacity-40"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>

                            <div className="mt-2.5 flex w-full items-center gap-2">
                                <select
                                    aria-label="Jump to a date with pending approvals"
                                    value={pendingOnDate ? filterDate : ''}
                                    disabled={pendingDates.length === 0}
                                    onChange={(e) => {
                                        if (e.target.value) goToDate(e.target.value);
                                    }}
                                    className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-white outline-none focus:ring-2 focus:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                    <option value="">
                                        {pendingDates.length === 0
                                            ? 'No dates with pending approvals'
                                            : 'Jump to pending date'}
                                    </option>
                                    {pendingDates.map((item) => (
                                        <option key={item.date} value={item.date}>
                                            {formatFilterDate(item.date)} · {item.count} pending
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    disabled={!jumpPendingDate}
                                    onClick={() => jumpPendingDate && goToDate(jumpPendingDate)}
                                    className="shrink-0 rounded-xl border border-amber-900/40 bg-amber-950 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-amber-900 disabled:opacity-40"
                                >
                                    Next
                                </button>
                            </div>

                            {filterDate !== today && (
                                <button
                                    type="button"
                                    onClick={() => goToDate(today)}
                                    className="mt-2.5 self-end text-[10px] font-extrabold uppercase tracking-widest text-blue-300 transition hover:text-white"
                                >
                                    Back to today
                                </button>
                            )}
                        </div>
                    </div>
                </motion.header>

                <Toast
                    message={toastMsg?.text ?? null}
                    type={toastMsg?.type}
                    onClose={() => setToastMsg(null)}
                />

                {/* MAIN ATTENDANCE TABLE */}
                <section className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/90 bg-white shadow-sm">
                    {isLoading && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/75 backdrop-blur-[2px]">
                            <div className="flex flex-col items-center gap-3">
                                <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
                                <span className="text-xs font-extrabold uppercase tracking-widest text-blue-700 animate-pulse">
                                    Loading records…
                                </span>
                            </div>
                        </div>
                    )}

                    <div className="custom-scrollbar overflow-x-auto">
                        <table className="app-data-table w-full border-collapse text-left">
                            <thead>
                                <tr className="bg-slate-950 text-white">
                                    <th className="px-6 py-4 text-[11px] font-extrabold uppercase tracking-widest">
                                        Student Worker
                                    </th>
                                    <th className="px-6 py-4 text-[11px] font-extrabold uppercase tracking-widest">
                                        Shift Details
                                    </th>
                                    <th className="px-6 py-4 text-[11px] font-extrabold uppercase tracking-widest">
                                        Task Description
                                    </th>
                                    <th className="px-6 py-4 text-right text-[11px] font-extrabold uppercase tracking-widest">
                                        Approval Status
                                    </th>
                                </tr>
                            </thead>

                            <motion.tbody
                                variants={containerVariants}
                                initial="hidden"
                                animate={!isLoading ? 'show' : 'hidden'}
                                className="divide-y divide-slate-100"
                            >
                                {!isLoading && records.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-16 text-center">
                                            <div className="flex flex-col items-center justify-center text-slate-400">
                                                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                                                    <FileBox className="h-7 w-7" />
                                                </div>
                                                <p className="text-sm font-extrabold text-slate-700">
                                                    No records found
                                                </p>
                                                <p className="mt-1 text-xs font-medium text-slate-400">
                                                    There are no attendance logs for{' '}
                                                    {formatFilterDate(filterDate)}.
                                                </p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    records.map((record) => {
                                        const studentName = record.user?.name || 'Unknown student';
                                        const studentId = record.user?.id;
                                        const accountDeleted = Boolean(
                                            record.account_deleted || record.user?.deleted_at
                                        );
                                        const homeCollege = homeDepartment(
                                            record.user?.profile?.course,
                                            record.user?.profile?.assigned_office
                                        );
                                        const yearLabel = formatYearLevel(
                                            record.user?.profile?.year_level
                                        );

                                        return (
                                            <motion.tr
                                                variants={rowVariants}
                                                key={record.id}
                                                className="group transition-colors duration-200 hover:bg-slate-50/80"
                                            >
                                                {/* Student Worker Column */}
                                                <td className="px-6 py-5 align-top">
                                                    <div className="flex items-center gap-3.5">
                                                        <UserAvatar
                                                            name={studentName}
                                                            picture={record.user?.profile_picture}
                                                            className="h-10 w-10 shrink-0 rounded-full border border-blue-100 bg-blue-50 text-sm text-blue-700"
                                                        />
                                                        <div>
                                                            <p className="text-sm font-extrabold text-slate-900 transition-colors group-hover:text-blue-700">
                                                                {studentName}
                                                            </p>
                                                            {accountDeleted && (
                                                                <span className="mt-1 inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                                                                    Account deleted
                                                                </span>
                                                            )}
                                                            {(yearLabel || homeCollege) && (
                                                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                                    {yearLabel && (
                                                                        <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-700">
                                                                            {yearLabel}
                                                                        </span>
                                                                    )}
                                                                    {homeCollege && (
                                                                        <span
                                                                            title={`Originally from ${homeCollege.fullName}, assigned to this office.`}
                                                                            className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800"
                                                                        >
                                                                            From{' '}
                                                                            {homeCollege.shortName}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                            <p className="mt-1 flex items-center gap-1 font-mono text-xs font-medium text-slate-500">
                                                                <User className="h-3 w-3 text-slate-400" />
                                                                {record.user?.profile
                                                                    ?.student_id_number || 'No ID'}
                                                            </p>
                                                            {canViewStudentDtr && studentId && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        openStudentDtr(
                                                                            studentId,
                                                                            record.time_in
                                                                        )
                                                                    }
                                                                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-blue-700 transition hover:bg-blue-100"
                                                                >
                                                                    <Eye className="h-3 w-3" />
                                                                    View DTR
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Shift Details Column */}
                                                <td className="px-6 py-5 align-top">
                                                    <div className="flex items-center gap-2 whitespace-nowrap font-mono text-sm font-bold text-slate-900">
                                                        <Clock className="h-4 w-4 text-blue-500" />
                                                        {formatTime(record.time_in)} —{' '}
                                                        {formatTime(record.time_out)}
                                                    </div>
                                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                                                            {record.work_type ||
                                                                record.attendance_type ||
                                                                'Assigned Duty'}
                                                        </span>
                                                        {record.check_in_method && (
                                                            <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                                                                {record.check_in_method === 'qr'
                                                                    ? 'QR Code'
                                                                    : 'Passcode'}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {(record.cleaning_before_path ||
                                                        record.cleaning_after_path) && (
                                                        <CleaningProofPhotos
                                                            layout="compact"
                                                            studentName={
                                                                record.user?.name || 'Student'
                                                            }
                                                            beforePath={record.cleaning_before_path}
                                                            beforeCapturedAt={
                                                                record.cleaning_before_captured_at
                                                            }
                                                            afterPath={record.cleaning_after_path}
                                                            afterCapturedAt={
                                                                record.cleaning_after_captured_at
                                                            }
                                                        />
                                                    )}
                                                </td>

                                                {/* Task Description Column */}
                                                <td className="max-w-xs px-6 py-5 align-top">
                                                    <p className="truncate text-sm font-medium text-slate-600 transition-all duration-300 group-hover:whitespace-normal group-hover:text-clip">
                                                        {record.task_description || (
                                                            <span className="italic text-slate-400">
                                                                No task description provided
                                                            </span>
                                                        )}
                                                    </p>
                                                </td>

                                                {/* Approval Status Column */}
                                                <td className="px-6 py-5 text-right align-top">
                                                    <div className="flex flex-col items-end gap-2">
                                                        {/* Total Hours Badge */}
                                                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-sm font-black text-slate-900 shadow-2xs">
                                                            {formatHours(
                                                                record.rendered_hour_event_id
                                                                    ? record.activity_hours
                                                                    : record.rendered_hours
                                                            )}{' '}
                                                            <span className="font-sans text-[11px] font-bold text-slate-500">
                                                                {record.rendered_hour_event_id
                                                                    ? 'activity hrs'
                                                                    : 'hrs'}
                                                            </span>
                                                        </div>

                                                        {/* Action Button / Status */}
                                                        {['approved', 'accepted'].includes(
                                                            String(record.status).toLowerCase()
                                                        ) ? (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700">
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                Accepted
                                                            </span>
                                                        ) : String(
                                                              record.status
                                                          ).toLowerCase() === 'rejected' ? (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-extrabold text-rose-700">
                                                                <X className="h-3.5 w-3.5" />
                                                                Rejected
                                                            </span>
                                                        ) : !record.time_out ? (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-extrabold text-slate-600">
                                                                <Clock className="h-3.5 w-3.5" />
                                                                Awaiting time out
                                                            </span>
                                                        ) : canApprove ||
                                                          (canApproveWspoStudents &&
                                                              isWspoOffice(
                                                                  record.user?.profile
                                                                      ?.assigned_office
                                                              )) ? (
                                                            <div className="flex items-center gap-1.5">
                                                                <button
                                                                    onClick={() =>
                                                                        handleDecision(
                                                                            record.id,
                                                                            'accepted'
                                                                        )
                                                                    }
                                                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700"
                                                                >
                                                                    <Check className="h-3.5 w-3.5" />
                                                                    Accept
                                                                </button>
                                                                <button
                                                                    onClick={() =>
                                                                        handleDecision(
                                                                            record.id,
                                                                            'rejected'
                                                                        )
                                                                    }
                                                                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50"
                                                                >
                                                                    <X className="h-3.5 w-3.5" />
                                                                    Reject
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-800">
                                                                <AlertCircle className="h-3.5 w-3.5" />
                                                                Awaiting supervisor
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                            </motion.tr>
                                        );
                                    })
                                )}
                            </motion.tbody>
                        </table>
                    </div>
                </section>

                {/* STUDENT DTR PANEL */}
                {canViewStudentDtr && (
                    <FeatureSection
                        id="student-dtr-panel"
                        defaultOpen
                        className="mt-0"
                        title="Edit DTR"
                        icon={
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200/80">
                                <CalendarRange className="h-4 w-4" />
                            </span>
                        }
                    >
                        {/* Panel Header & Controls */}
                        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 bg-slate-50/70 p-6 xl:flex-row xl:items-center">
                            <div>
                                <h3 className="text-lg font-black tracking-tight text-slate-900">
                                    Student Daily Time Record
                                </h3>
                                <p className="mt-0.5 text-xs font-medium text-slate-500">
                                    {canApprove
                                        ? 'Select a student to view their DTR, enter manual overrides, or generate official printouts.'
                                        : canApproveWspoStudents
                                          ? 'View any working student DTR. Add or edit time in and time out even when no DTR is recorded yet.'
                                          : 'Select any working student and month to view or print their official WSPO DTR.'}
                                </p>
                            </div>

                            <div className="flex w-full flex-wrap items-center gap-2.5 xl:w-auto">
                                {/* Search Student Input */}
                                <div className="relative min-w-50 flex-1">
                                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="search"
                                        value={studentSearch}
                                        onChange={(e) => setStudentSearch(e.target.value)}
                                        placeholder="Search student or ID…"
                                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm font-bold text-slate-700 outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                                    />
                                </div>

                                {/* Select Student Dropdown */}
                                <select
                                    value={selectedStudentId}
                                    onChange={(e) => setSelectedStudentId(e.target.value)}
                                    className="min-w-50 flex-1 cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                                >
                                    {filteredStudents.length === 0 ? (
                                        <option value="">No students found</option>
                                    ) : (
                                        filteredStudents.map((student) => (
                                            <option key={student.id} value={student.id}>
                                                {student.name}
                                                {student.profile?.organization_officer &&
                                                student.profile?.officer_position
                                                    ? ` ✓ ${student.profile.officer_position}`
                                                    : ''}{' '}
                                                {student.profile?.student_id_number
                                                    ? `(${student.profile.student_id_number})`
                                                    : ''}
                                            </option>
                                        ))
                                    )}
                                </select>

                                {/* Month Picker */}
                                <input
                                    type="month"
                                    value={dtrMonth}
                                    onChange={(e) => setDtrMonth(e.target.value)}
                                    className="w-auto cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                                />

                                {/* Actions */}
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setDtrPreviewOpen(true)}
                                        disabled={!selectedStudentId}
                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50"
                                    >
                                        <Eye className="h-4 w-4" />
                                        View DTR
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => window.print()}
                                        disabled={!selectedStudentId}
                                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-indigo-600 disabled:opacity-50"
                                    >
                                        <Printer className="h-4 w-4" />
                                        Print DTR
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="border-b border-slate-100 bg-white px-6 py-3.5">
                            <p className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-800">
                                Before printing, set the print dialog margins to{' '}
                                <span className="font-extrabold">None</span> and scale to{' '}
                                <span className="font-extrabold">100%</span>. The DTR is positioned
                                for the left half of the page. Extra margins or a different scale
                                shift it, so it will not sit in the center of that half after the
                                page is folded.
                            </p>
                        </div>

                        {/* Selected Student Mini-Profile */}
                        <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-white px-6 py-5">
                            <div className="flex items-center gap-4">
                                <UserAvatar
                                    name={dtrStudentName}
                                    picture={
                                        students.find(
                                            (student) => String(student.id) === selectedStudentId
                                        )?.profile_picture
                                    }
                                    className="h-12 w-12 rounded-full border-2 border-slate-200 bg-slate-100 text-base text-slate-600"
                                />
                                <div>
                                    <h4 className="flex items-center gap-2 text-base font-black text-slate-900">
                                        {dtrStudentName || 'Select a student'}
                                        {shownAccountDeleted && (
                                            <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                                                Account Deleted
                                            </span>
                                        )}
                                    </h4>
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                        <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
                                            {dtrProfile.student_id_number || 'N/A'}
                                        </span>
                                        <span className="text-xs font-bold text-slate-600">
                                            {dtrProfile.assigned_office || 'Unassigned Office'}
                                        </span>
                                        {selectedYearLabel && (
                                            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                                                {selectedYearLabel}
                                            </span>
                                        )}
                                        {selectedHomeDepartment && (
                                            <span
                                                title={`Originally from ${selectedHomeDepartment.fullName}, assigned to this office.`}
                                                className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800"
                                            >
                                                From {selectedHomeDepartment.shortName}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            {dtrLoading && (
                                <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-indigo-700">
                                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest">
                                        Loading DTR
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Manual DTR Override Form */}
                        {canEditDtr && (
                            <div className="border-b border-indigo-100 bg-indigo-50/35 px-6 py-5">
                                <h4 className="mb-3 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-indigo-700">
                                    <PenLine className="h-3.5 w-3.5" />
                                    Manual Timesheet Override
                                </h4>
                                <form
                                    id="manual-dtr-form"
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        saveManualTimes();
                                    }}
                                    className="space-y-3"
                                >
                                    {manualShifts.map((shift, index) => (
                                        <div
                                            key={shift.key}
                                            className={`grid grid-cols-1 items-end gap-3 sm:grid-cols-2 ${
                                                !manualEditingId && manualShifts.length > 1
                                                    ? 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]'
                                                    : 'lg:grid-cols-3'
                                            }`}
                                        >
                                            <div>
                                                <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                                    {manualShifts.length > 1
                                                        ? `Shift ${index + 1} date`
                                                        : 'Date'}
                                                </label>
                                                <input
                                                    type="date"
                                                    value={shift.date}
                                                    onChange={(event) =>
                                                        updateManualShift(shift.key, {
                                                            date: event.target.value,
                                                        })
                                                    }
                                                    required
                                                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 shadow-2xs outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                                    Time In
                                                </label>
                                                <input
                                                    type="time"
                                                    value={shift.timeIn}
                                                    onChange={(event) =>
                                                        updateManualShift(shift.key, {
                                                            timeIn: event.target.value,
                                                        })
                                                    }
                                                    required
                                                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-bold text-slate-800 shadow-2xs outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                                                />
                                            </div>
                                            <div>
                                                <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                                    Time Out
                                                </label>
                                                <input
                                                    type="time"
                                                    value={shift.timeOut}
                                                    onChange={(event) =>
                                                        updateManualShift(shift.key, {
                                                            timeOut: event.target.value,
                                                        })
                                                    }
                                                    required
                                                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-bold text-slate-800 shadow-2xs outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                                                />
                                            </div>
                                            {!manualEditingId && manualShifts.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setManualShifts((current) =>
                                                            current.filter(
                                                                (row) => row.key !== shift.key
                                                            )
                                                        )
                                                    }
                                                    className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                                                    aria-label={`Remove shift ${index + 1}`}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                    Remove
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-end">
                                        <div className="min-w-0 flex-1">
                                            <label className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                                Duty Note (Optional)
                                            </label>
                                            <input
                                                type="text"
                                                value={manualNote}
                                                onChange={(event) =>
                                                    setManualNote(event.target.value)
                                                }
                                                placeholder="e.g. System glitch, forgot to logout"
                                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-2xs outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20"
                                            />
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {!manualEditingId && manualShifts.length < 10 && (
                                                <button
                                                    type="button"
                                                    onClick={addManualShift}
                                                    className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-4 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50"
                                                >
                                                    <Plus className="h-4 w-4" />
                                                    Add shift
                                                </button>
                                            )}
                                            <button
                                                type="submit"
                                                disabled={manualSaving || !selectedStudentId}
                                                className="inline-flex h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:opacity-50"
                                            >
                                                {manualSaving
                                                    ? 'Saving…'
                                                    : manualEditingId
                                                      ? 'Update'
                                                      : manualShifts.length > 1
                                                        ? `Save ${manualShifts.length} shifts`
                                                        : 'Save'}
                                            </button>
                                            {manualEditingId && (
                                                <button
                                                    type="button"
                                                    onClick={resetManualForm}
                                                    className="h-[42px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                                                >
                                                    Cancel
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </form>
                                <p className="mt-3 flex items-start gap-1.5 text-[11px] font-semibold leading-relaxed text-slate-500">
                                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                                    {manualEditingId
                                        ? 'Updating replaces the previous times and keeps the entry accepted.'
                                        : 'Add one or more shifts, then save them together. Each shift is accepted as its own row, even when the student has no DTR for that date. To drop hours that were used for class, select the rows below and delete them with a remark.'}
                                </p>
                            </div>
                        )}

                        {/* DTR Table View */}
                        {canEditDtr && shownHistory.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white px-6 py-3">
                                <p className="text-xs font-bold text-slate-500">
                                    {selectedDtrIds.length === 0
                                        ? 'Select rows to remove duty time that was used for class.'
                                        : `${selectedDtrIds.length} selected`}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => openDeleteDialog(selectedDtrIds)}
                                    disabled={selectedDtrIds.length === 0}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-40"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete selected
                                </button>
                            </div>
                        )}
                        <div className="custom-scrollbar overflow-x-auto">
                            <table className="app-data-table w-full border-collapse text-left text-sm">
                                <thead>
                                    <tr className="bg-slate-950 text-white">
                                        {canEditDtr && (
                                            <th className="w-12 px-4 py-3.5">
                                                <input
                                                    type="checkbox"
                                                    checked={allShownSelected}
                                                    onChange={toggleAllShownDtr}
                                                    aria-label="Select all DTR rows"
                                                    className="h-4 w-4 accent-indigo-500"
                                                />
                                            </th>
                                        )}
                                        <th className="px-6 py-3.5 text-[11px] font-extrabold uppercase tracking-widest">
                                            Date
                                        </th>
                                        <th className="px-6 py-3.5 text-center text-[11px] font-extrabold uppercase tracking-widest">
                                            Time In
                                        </th>
                                        <th className="px-6 py-3.5 text-center text-[11px] font-extrabold uppercase tracking-widest">
                                            Time Out
                                        </th>
                                        <th className="px-6 py-3.5 text-[11px] font-extrabold uppercase tracking-widest">
                                            Duty Details
                                        </th>
                                        <th className="px-6 py-3.5 text-center text-[11px] font-extrabold uppercase tracking-widest">
                                            Status
                                        </th>
                                        <th className="px-6 py-3.5 text-right text-[11px] font-extrabold uppercase tracking-widest">
                                            Hours
                                        </th>
                                        {canEditDtr && (
                                            <th className="px-6 py-3.5 text-right text-[11px] font-extrabold uppercase tracking-widest">
                                                Action
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {shownHistory.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={canEditDtr ? 8 : 6}
                                                className="px-6 py-12 text-center text-slate-400"
                                            >
                                                <div className="flex flex-col items-center">
                                                    <Calendar className="mb-2.5 h-8 w-8 text-slate-300" />
                                                    <span className="text-xs font-bold text-slate-600">
                                                        {selectedStudentId
                                                            ? canEditDtr
                                                                ? 'No DTR is recorded for this period. Use Manual Timesheet Override above to add one or more shifts.'
                                                                : 'No DTR records found for this period.'
                                                            : 'Choose a student to view their DTR.'}
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        shownHistory.map((log) => (
                                            <tr
                                                key={log.id}
                                                className="group transition-colors hover:bg-slate-50/80"
                                            >
                                                {canEditDtr && (
                                                    <td className="px-4 py-4">
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedDtrIds.includes(log.id)}
                                                            onChange={() => toggleDtrSelection(log.id)}
                                                            aria-label={`Select DTR row ${log.id}`}
                                                            className="h-4 w-4 accent-indigo-500"
                                                        />
                                                    </td>
                                                )}
                                                <td className="whitespace-nowrap px-6 py-4 font-bold text-slate-900">
                                                    {log.time_in
                                                        ? new Date(log.time_in).toLocaleDateString(
                                                              'en-US',
                                                              {
                                                                  weekday: 'short',
                                                                  month: 'short',
                                                                  day: 'numeric',
                                                                  year: 'numeric',
                                                              }
                                                          )
                                                        : '—'}
                                                </td>
                                                <td className="px-6 py-4 text-center font-mono font-semibold text-slate-700">
                                                    {log.time_in
                                                        ? new Date(log.time_in).toLocaleTimeString(
                                                              'en-US',
                                                              {
                                                                  hour: 'numeric',
                                                                  minute: '2-digit',
                                                              }
                                                          )
                                                        : '--:--'}
                                                </td>
                                                <td className="px-6 py-4 text-center font-mono font-semibold text-slate-700">
                                                    {log.time_out
                                                        ? new Date(log.time_out).toLocaleTimeString(
                                                              'en-US',
                                                              {
                                                                  hour: 'numeric',
                                                                  minute: '2-digit',
                                                              }
                                                          )
                                                        : '--:--'}
                                                </td>
                                                <td className="px-6 py-4 text-slate-700">
                                                    <div className="text-xs font-extrabold text-slate-800">
                                                        {log.work_type ||
                                                            log.attendance_type ||
                                                            'Regular Duty'}
                                                    </div>
                                                    {log.check_in_method && (
                                                        <span className="mt-1 inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-600">
                                                            {log.check_in_method === 'qr'
                                                                ? 'QR Code'
                                                                : 'Passcode'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <span
                                                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                                            ['approved', 'accepted'].includes(
                                                                String(log.status).toLowerCase()
                                                            )
                                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                                                : String(
                                                                        log.status
                                                                    ).toLowerCase() === 'rejected'
                                                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                                                  : 'border-amber-200 bg-amber-50 text-amber-700'
                                                        }`}
                                                    >
                                                        {['approved', 'accepted'].includes(
                                                            String(log.status).toLowerCase()
                                                        )
                                                            ? 'Accepted'
                                                            : String(log.status).toLowerCase() ===
                                                                'rejected'
                                                              ? 'Rejected'
                                                              : log.time_out
                                                                ? 'Pending'
                                                                : 'Timed in'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-right font-mono text-base font-black text-slate-900">
                                                    {hoursFor(log).toFixed(2)}
                                                </td>
                                                {canEditDtr && (
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="inline-flex items-center justify-end gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => beginManualEdit(log)}
                                                                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50"
                                                            >
                                                                <PenLine className="h-3.5 w-3.5" />
                                                                Edit
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openDeleteDialog([log.id])}
                                                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                Delete
                                                            </button>
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                                <tfoot>
                                    <tr className="border-t border-slate-200 bg-slate-50/90">
                                        <td
                                            colSpan={canEditDtr ? 6 : 5}
                                            className="px-6 py-4 text-right text-[11px] font-extrabold uppercase tracking-widest text-slate-500"
                                        >
                                            Total Validated Hours
                                        </td>
                                        <td className="bg-indigo-50/60 px-6 py-4 text-right font-mono text-lg font-black text-indigo-700">
                                            {dtrTotalHours.toFixed(2)}
                                        </td>
                                        {canEditDtr && <td className="bg-indigo-50/60" />}
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </FeatureSection>
                )}

                <HourLimitApprovalsPanel readOnly={userRole === 'Super Admin'} userRole={userRole} />

                <ClassClockInRequestsPanel
                    readOnly={userRole === 'Super Admin'}
                    onToast={(message, type = 'success') => setToastMsg({ text: message, type })}
                    onChanged={() => {
                        fetchAttendance(filterDate);
                        fetchPendingDates();
                    }}
                />

                <ManualAttendanceRequestsPanel
                    readOnly={userRole === 'Super Admin' || userRole === 'WSPO Staff'}
                    onToast={(message, type = 'success') => setToastMsg({ text: message, type })}
                    onChanged={() => {
                        fetchAttendance(filterDate);
                        fetchPendingDates();
                        setDtrReloadKey((key) => key + 1);
                    }}
                />

                {canManageHolidays && (
                    <HolidayManager
                        onChange={setHolidays}
                        onToast={(message, type = 'success') => setToastMsg({ text: message, type })}
                    />
                )}
            </div>

            {typeof document !== 'undefined' &&
                createPortal(
                    <AnimatePresence>
                        {deleteTargets && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm print:hidden"
                                {...bindPopup(() => {
                                    if (!deleteSaving) setDeleteTargets(null);
                                })}
                            >
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.96, y: 16 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.96, y: 16 }}
                                    className="w-full max-w-lg rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-2xl"
                                    onClick={(event) => event.stopPropagation()}
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <h3 className="text-lg font-black tracking-tight text-slate-900">
                                                {deleteTargets.length === 1
                                                    ? 'Remove DTR entry'
                                                    : `Remove ${deleteTargets.length} DTR entries`}
                                            </h3>
                                            <p className="mt-1 text-sm font-medium leading-relaxed text-slate-500">
                                                These hours leave the student&apos;s record. A remark
                                                is required, for example when the duty time was used
                                                for class.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!deleteSaving) setDeleteTargets(null);
                                            }}
                                            className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50"
                                            aria-label="Close"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <label className="mb-1.5 mt-5 block text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                        Remark
                                    </label>
                                    <textarea
                                        value={deleteRemark}
                                        onChange={(event) => setDeleteRemark(event.target.value)}
                                        rows={3}
                                        required
                                        maxLength={1000}
                                        placeholder="e.g. Duty hours were used for class"
                                        className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                                    />
                                    <div className="mt-5 flex justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setDeleteTargets(null)}
                                            disabled={deleteSaving}
                                            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={confirmDeleteDtr}
                                            disabled={deleteSaving || deleteRemark.trim().length < 3}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-rose-700 disabled:opacity-50"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            {deleteSaving ? 'Removing…' : 'Remove'}
                                        </button>
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>,
                    document.body
                )}

            {/* PRINT / VIEW DTR MODAL */}
            {typeof document !== 'undefined' &&
                createPortal(
                    <AnimatePresence>
                        {canViewStudentDtr && dtrPreviewOpen && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm print:hidden"
                                {...bindPopup(() => setDtrPreviewOpen(false))}
                            >
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.96, y: 16 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.96, y: 16 }}
                                    className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl"
                                    onClick={(event) => event.stopPropagation()}
                                >
                                    <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-4 bg-slate-950 px-6 py-4 text-white">
                                        <div className="flex items-center gap-3">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30">
                                                <FileBox className="h-5 w-5" />
                                            </span>
                                            <div>
                                                <h3 className="text-base font-black tracking-tight text-white">
                                                    Official DTR Preview
                                                </h3>
                                                <p className="mt-0.5 font-mono text-xs font-medium text-slate-400">
                                                    {dtrStudentName} • {dtrProfile.student_id_number}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2.5">
                                            <button
                                                type="button"
                                                onClick={() => window.print()}
                                                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-500"
                                            >
                                                <Printer className="h-4 w-4" />
                                                Print Document
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDtrPreviewOpen(false)}
                                                className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
                                                aria-label="Close"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>

                                    <p className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs font-medium leading-relaxed text-amber-800">
                                        Before printing, set margins to{' '}
                                        <span className="font-extrabold">None</span> and scale to{' '}
                                        <span className="font-extrabold">100%</span>. The DTR is
                                        positioned for the left half of the page. Extra margins or
                                        a different scale shift it, so it will not sit in the center
                                        of that half after the page is folded.
                                    </p>

                                    <div className="custom-scrollbar flex-1 overflow-y-auto bg-slate-200/60 p-6">
                                        {dtrLoading ? (
                                            <div className="flex h-64 flex-col items-center justify-center text-indigo-600">
                                                <div className="mb-4 h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
                                                <p className="text-xs font-extrabold uppercase tracking-widest animate-pulse">
                                                    Generating Document…
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="dtr-paper mx-auto w-fit max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                                                <TimesheetPrintView
                                                    fullName={dtrStudentName}
                                                    studentProfile={dtrProfile}
                                                    history={shownHistory}
                                                    totalHours={dtrTotalHours}
                                                    penaltyHours={shownPenaltyHours}
                                                    startDate={dtrStart}
                                                    endDate={dtrEnd}
                                                    holidays={holidays}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>,
                    document.body
                )}
        </>
    );
};

export default AttendanceMonitor;
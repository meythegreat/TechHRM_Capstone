export const REALTIME_EVENT = 'wospis:realtime';

let refreshTimer: number | null = null;

/** Collapse bursts of refreshes so one save cannot refetch every open panel in a loop. */
export function emitRealtimeRefresh() {
    if (typeof window === 'undefined') return;
    if (refreshTimer !== null) return;
    refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        window.dispatchEvent(new CustomEvent(REALTIME_EVENT));
    }, 400);
}

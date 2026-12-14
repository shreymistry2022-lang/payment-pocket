export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
export const DEMO_MAX_CHANGES = 15;
export const DEMO_BUY_URL =
  import.meta.env.VITE_BUY_URL ||
  'https://www.etsy.com/ca/listing/4639343943/debt-payoff-digital-planner-debt-payment?sr_prefetch=1&pf_from=shop_home&ref=shop_home_active_1&pro=1&dd=1&logging_key=d3ab838bebd14f75799c77e67758c12590dd8682%3A4639343943';

const STORAGE_KEY = 'pp_demo_changes_used_v1';

type Listener = (used: number, limitReached: boolean) => void;
const listeners = new Set<Listener>();

export function getDemoChangesUsed(): number {
  if (!IS_DEMO_MODE) return 0;
  try {
    const val = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
    return Number.isNaN(val) ? 0 : Math.min(DEMO_MAX_CHANGES, Math.max(0, val));
  } catch {
    return 0;
  }
}

export function getDemoChangesRemaining(): number {
  return Math.max(0, DEMO_MAX_CHANGES - getDemoChangesUsed());
}

export function subscribeDemoChanges(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(used: number, limitReached: boolean) {
  for (const fn of listeners) fn(used, limitReached);
}

/**
 * Consumes 1 free demo change. Returns true if allowed, false if limit reached.
 */
export function consumeDemoChange(): boolean {
  if (!IS_DEMO_MODE) return true;
  const used = getDemoChangesUsed();
  if (used >= DEMO_MAX_CHANGES) {
    notify(used, true);
    return false;
  }
  const next = used + 1;
  try {
    localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // ignore storage quota errors
  }
  notify(next, false);
  return true;
}

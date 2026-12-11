import { isAdminContentFrame } from '@/lib/embed';
import { isAllowedParentOrigin, type ParentOriginAllowlistEnv } from '@/lib/parentOriginAllowlist';
import { expectedParentOrigin, isParentShellSettingsMessage } from '@/lib/parentOrigin';

type AncestorList = {
  length: number;
  item?: (index: number) => string | null;
  [index: number]: string | undefined;
};

/**
 * `location.ancestorOrigins` when this browser provides it.
 * Firefox leaves the property unset. A list of length 0 is present: the
 * browser reported no ancestor above this frame.
 */
function ancestorOriginList(): AncestorList | null {
  if (typeof window === 'undefined') return null;
  const list = (window.location as Location & { ancestorOrigins?: AncestorList | null })
    .ancestorOrigins;
  if (list == null || typeof list.length !== 'number') return null;
  return list;
}

function ancestorAt(list: AncestorList, index: number): string | null {
  const indexed = list[index];
  if (typeof indexed === 'string' && indexed.length > 0) return indexed;
  if (typeof list.item !== 'function') return null;
  const value = list.item(index);
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * True when this embedded frame may trust its immediate parent.
 *
 * The outer admin chrome (`isAdminContentFrame()` false) still requires
 * `expectedParentOrigin()` to be on the parent allowlist.
 *
 * A nested content frame's parent is the admin chrome, which is this origin.
 * The chrome mounts that frame only after its own allowlist check. `window.parent`
 * must not be `window.top`, so a same-origin page cannot frame admin with no
 * shell above it. When `ancestorOrigins` is present, the shell above the chrome
 * (`ancestorOrigins[1]`) must be allowlisted. A shorter list has no shell host
 * to check, so the frame is not trusted. Firefox does not provide
 * `ancestorOrigins`, so the nesting checks above are the gate there.
 */
export function isTrustedParentFrame(env?: ParentOriginAllowlistEnv): boolean {
  if (typeof window === 'undefined') return false;
  if (!isAdminContentFrame()) {
    return isAllowedParentOrigin(expectedParentOrigin(), env);
  }
  if (window.parent === window || window.parent === window.top) return false;

  let parentOrigin: string;
  try {
    parentOrigin = window.parent.location.origin;
  } catch {
    return false;
  }
  if (!parentOrigin || parentOrigin !== window.location.origin) return false;

  const ancestors = ancestorOriginList();
  if (!ancestors) return true;
  if (ancestors.length < 2) return false;
  if (ancestorAt(ancestors, 0) !== window.location.origin) return false;
  return isAllowedParentOrigin(ancestorAt(ancestors, 1), env);
}

/**
 * Settings message from the parent this frame is allowed to trust.
 * A same-origin content frame names that parent from `parent.location`, which
 * `expectedParentOrigin()` can read when the referrer is stripped.
 */
export function isTrustedParentSettingsMessage(
  event: MessageEvent | undefined,
  env?: ParentOriginAllowlistEnv,
): boolean {
  if (!isParentShellSettingsMessage(event)) return false;
  return isTrustedParentFrame(env);
}

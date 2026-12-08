import type { AuthContext } from './rbac.js';

export function isFamily(auth: AuthContext): boolean {
  return auth.userType === 'parent' || auth.userType === 'student';
}

// Column names are selected by the route. Only values come from the caller.
export function schoolScope(auth: AuthContext, column: 'school_id' | 'st.school_id' | 'a.school_id' = 'school_id') {
  const global = auth.userType === 'super_admin' && auth.activeWorkspace?.schoolId == null;
  return global
    ? { sql: '', params: [] as (string | number)[] }
    : { sql: ' AND ' + column + ' = ?', params: [auth.schoolId ?? 0] as (string | number)[] };
}

export function studentScope(auth: AuthContext) {
  const scope = schoolScope(auth, 'st.school_id');
  if (isFamily(auth)) {
    scope.sql += ' AND (st.parent_user_id = ? OR (st.parent_user_id IS NULL AND st.parent_email = ?))';
    scope.params.push(auth.userId, auth.email);
  }
  return scope;
}

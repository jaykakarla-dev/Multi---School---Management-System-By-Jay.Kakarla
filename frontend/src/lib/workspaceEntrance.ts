import type { AuthUser } from '../context/AuthContext';
const entrances:Record<string,[string,string]>={
  super_admin:['saas','schools'],school_admin:['dashboard','*'],academics_exams:['exams','exams'],
  finance_fees:['fees','fees'],biometric_attendance:['attendance','attendance'],transport_gps:['transport','gps'],
  communication_hub:['communication','communication'],hr_payroll:['hr','hr'],operations_lms:['operations','inventory'],
  reports_ai:['reports','reports'],parent_portal:['kids-portal','students'],driver_portal:['transport','gps']
};
const panelNames: Record<string, string> = {
  school_admin: 'School Admin Panel', teacher: 'Teacher Panel', staff: 'Staff Panel',
  parent: 'Parent Panel', student: 'Student Panel', driver: 'Driver Panel',
};
export function workspaceName(account: AuthUser) {
  return account.userType === 'super_admin' ? 'SaaS ERP' : panelNames[account.userType] ?? 'School Panel';
}
export function workspaceBase(account: AuthUser) {
  return account.userType === 'super_admin' ? '/app' : '/panel';
}
export function workspaceEntrance(account:AuthUser){
  const ws=account.activeWorkspace;
  const permitted=([page,grant]:[string,string])=>account.userType==='super_admin' || (page!=='saas' && (grant==='*' || ws?.permissions[grant]?.view || ws?.permissions['*']?.view));
  const preferred=entrances[ws?.workspaceSlug ?? ''];
  if(preferred && permitted(preferred))return workspaceBase(account)+'/'+preferred[0];
  const options:[string,string][]=[['students','students'],['fees','fees'],['exams','exams'],['attendance','attendance'],['transport','gps'],['lms','lms'],['communication','communication'],['hr','hr'],['reports','reports'],['websites','websites']];
  return workspaceBase(account)+'/'+(options.find(permitted)?.[0] ?? 'dashboard');
}

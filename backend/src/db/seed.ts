import { env } from '../config/env.js';
import { newSeedPassword } from '../security/seedCredentials.js';
import type { RowDataPacket } from 'mysql2/promise';
import { loadDevicesConfig } from '../config/devices.js';
import { encryptAES256, hashPassword } from '../security/crypto.js';
import { execResult, queryRows } from './pool.js';
import { ensureCoreSchema } from './schema.js';
import { runPhase3Seed } from './seed_phase3.js';
import { runPhase4Seed } from './seed_phase4.js';
import { runPhase5Seed } from './seed_phase5.js';
import { runWebsitesSeed } from './seed_websites.js';
import { ensureInitialDeveloperKeyAndInstallState } from '../security/licensing.js';

export const ALL_MODULE_KEYS = [
  'schools',
  'subscriptions',
  'workspaces',
  'roles',
  'users',
  'websites',
  'smtp',
  'security',
  'backups',
  'devices',
  'students',
  'fees',
  'exams',
  'attendance',
  'gps',
  'communication',
  'hr',
  'inventory',
  'library',
  'hostel',
  'lms',
  'reports',
  'ai_assistant',
] as const;

interface IdRow extends RowDataPacket {
  id: number;
}

async function upsertSubscriptionPlan(plan: {
  code: string;
  name: string;
  priceMonthly: number;
  priceYearly: number;
  maxStudents: number;
  maxStaff: number;
  features: string[];
}): Promise<number> {
  await execResult(
    `INSERT INTO subscription_plans (code, name, price_monthly, price_yearly, max_students, max_staff, features_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), price_monthly = VALUES(price_monthly),
       price_yearly = VALUES(price_yearly), max_students = VALUES(max_students),
       max_staff = VALUES(max_staff), features_json = VALUES(features_json)`,
    [plan.code, plan.name, plan.priceMonthly, plan.priceYearly, plan.maxStudents, plan.maxStaff, JSON.stringify(plan.features)]
  );
  const rows = await queryRows<IdRow>(`SELECT id FROM subscription_plans WHERE code = ? LIMIT 1`, [plan.code]);
  return rows[0]!.id;
}

async function upsertSchool(school: {
  code: string;
  name: string;
  slug: string;
  domain: string;
  email: string;
  phone: string;
  address: string;
  planId: number;
  themeColor: string;
  maxStudents: number;
}): Promise<number> {
  await execResult(
    `INSERT INTO schools (code, name, slug, domain, email, phone, address, subscription_plan_id, status, theme_color, max_students)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), email = VALUES(email), phone = VALUES(phone),
       address = VALUES(address), subscription_plan_id = VALUES(subscription_plan_id)`,
    [school.code, school.name, school.slug, school.domain, school.email, school.phone, school.address, school.planId, school.themeColor, school.maxStudents]
  );
  const rows = await queryRows<IdRow>(`SELECT id FROM schools WHERE code = ? LIMIT 1`, [school.code]);
  return rows[0]!.id;
}

async function upsertWorkspace(ws: {
  schoolId: number | null;
  slug: string;
  name: string;
  category: 'platform' | 'academic' | 'finance' | 'operations' | 'communication' | 'portal';
  icon: string;
  description: string;
  sortOrder: number;
}): Promise<number> {
  const existing = await queryRows<IdRow>(
    ws.schoolId === null
      ? `SELECT id FROM workspaces WHERE school_id IS NULL AND slug = ? LIMIT 1`
      : `SELECT id FROM workspaces WHERE school_id = ? AND slug = ? LIMIT 1`,
    ws.schoolId === null ? [ws.slug] : [ws.schoolId, ws.slug]
  );
  if (existing[0]) return existing[0].id;
  const res = await execResult(
    `INSERT INTO workspaces (school_id, slug, name, category, icon, description, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [ws.schoolId, ws.slug, ws.name, ws.category, ws.icon, ws.description, ws.sortOrder]
  );
  return res.insertId;
}

async function upsertRoleWithPermissions(params: {
  schoolId: number | null;
  workspaceId: number | null;
  slug: string;
  name: string;
  description: string;
  isSystem?: boolean;
  permissions: Record<string, { create?: boolean; view?: boolean; edit?: boolean; manage?: boolean; delete?: boolean; import?: boolean; export?: boolean; print?: boolean }>;
}): Promise<number> {
  const existing = await queryRows<IdRow>(
    params.schoolId === null
      ? `SELECT id FROM roles WHERE school_id IS NULL AND slug = ? LIMIT 1`
      : `SELECT id FROM roles WHERE school_id = ? AND slug = ? LIMIT 1`,
    params.schoolId === null ? [params.slug] : [params.schoolId, params.slug]
  );
  let roleId: number;
  if (existing[0]) {
    roleId = existing[0].id;
  } else {
    const res = await execResult(
      `INSERT INTO roles (school_id, workspace_id, slug, name, description, is_system)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [params.schoolId, params.workspaceId, params.slug, params.name, params.description, params.isSystem ? 1 : 0]
    );
    roleId = res.insertId;
  }

  for (const [moduleKey, p] of Object.entries(params.permissions)) {
    await execResult(
      `INSERT INTO role_permissions
       (role_id, module_key, can_create, can_view, can_edit, can_manage, can_delete, can_import, can_export, can_print)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         can_create = VALUES(can_create), can_view = VALUES(can_view), can_edit = VALUES(can_edit),
         can_manage = VALUES(can_manage), can_delete = VALUES(can_delete),
         can_import = VALUES(can_import), can_export = VALUES(can_export), can_print = VALUES(can_print)`,
      [
        roleId,
        moduleKey,
        p.create ? 1 : 0,
        p.view ? 1 : 0,
        p.edit ? 1 : 0,
        p.manage ? 1 : 0,
        p.delete ? 1 : 0,
        p.import ? 1 : 0,
        p.export ? 1 : 0,
        p.print ? 1 : 0,
      ]
    );
  }
  return roleId;
}

async function upsertUser(user: {
  schoolId: number | null;
  userType: 'super_admin' | 'school_admin' | 'staff' | 'teacher' | 'parent' | 'student' | 'driver';
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  govId: string;
  emergencyContact: string;
}): Promise<number> {
  const existing = await queryRows<IdRow>(`SELECT id FROM users WHERE email = ? LIMIT 1`, [user.email]);
  if (existing[0]) return existing[0].id;
  const hash = await hashPassword(newSeedPassword(user.email, user.userType === 'super_admin'));
  const res = await execResult(
    `INSERT INTO users
     (school_id, user_type, full_name, email, phone, password_hash, department, designation, gov_id_enc, emergency_contact_enc, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      user.schoolId,
      user.userType,
      user.fullName,
      user.email,
      user.phone,
      hash,
      user.department,
      user.designation,
      encryptAES256(user.govId),
      encryptAES256(user.emergencyContact),
    ]
  );
  return res.insertId;
}

async function bindUserWorkspace(params: {
  userId: number;
  schoolId: number | null;
  workspaceId: number;
  roleId: number;
  isDefault?: boolean;
}): Promise<void> {
  await execResult(
    `INSERT INTO user_workspaces (user_id, school_id, workspace_id, role_id, is_default, status)
     VALUES (?, ?, ?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), is_default = VALUES(is_default), status = 'active'`,
    [params.userId, params.schoolId, params.workspaceId, params.roleId, params.isDefault ? 1 : 0]
  );
}

const fullPerm = {
  create: true,
  view: true,
  edit: true,
  manage: true,
  delete: true,
  import: true,
  export: true,
  print: true,
};

export async function runSeed(): Promise<void> {
  if (env.NODE_ENV === 'test' && !/^multi_school_qa_[a-z0-9_]+$/.test(env.DB_NAME)) throw new Error('Use an isolated QA database for tests');
  if (env.NODE_ENV === 'production' && !env.ERP_BOOTSTRAP_ADMIN_PASSWORD) throw new Error('Set ERP_BOOTSTRAP_ADMIN_PASSWORD before initializing a production database');
  await ensureCoreSchema();

  const starterPlanId = await upsertSubscriptionPlan({
    code: 'STARTER_SCHOOL',
    name: 'Starter Campus',
    priceMonthly: 2999,
    priceYearly: 29990,
    maxStudents: 800,
    maxStaff: 120,
    features: ['Core ERP', 'Fee Collection', 'Exams & Report Cards', 'Parent Communication'],
  });
  const proPlanId = await upsertSubscriptionPlan({
    code: 'ENTERPRISE_MULTI',
    name: 'Enterprise Complete Multi-School',
    priceMonthly: 7999,
    priceYearly: 79990,
    maxStudents: 10000,
    maxStaff: 1500,
    features: ['All 300+ Capabilities', 'Biometric ZKTeco ADMS', 'Live GPS Tracking', 'Python AI Assistant', '6 Apps Ecosystem'],
  });

  const horizonId = await upsertSchool({
    code: 'HORIZON',
    name: 'Horizon International Academy',
    slug: 'horizon-international',
    domain: 'horizon.multischoolerp.local',
    email: 'admissions@horizonacademy.edu',
    phone: '+91-98200-11223',
    address: 'Plot 14, Knowledge Park Phase II, Pune 411057',
    planId: proPlanId,
    themeColor: '#1E3A8A',
    maxStudents: 3500,
  });

  const oakridgeId = await upsertSchool({
    code: 'OAKRIDGE',
    name: 'Oakridge STEM High School',
    slug: 'oakridge-stem',
    domain: 'oakridge.multischoolerp.local',
    email: 'office@oakridgestem.edu',
    phone: '+91-98200-44556',
    address: '88 Innovation Boulevard, Bengaluru 560100',
    planId: starterPlanId,
    themeColor: '#0F766E',
    maxStudents: 1500,
  });

  await execResult(
    `INSERT IGNORE INTO saas_invoices (school_id, plan_id, invoice_number, amount, currency, status, due_date, paid_at, notes)
     VALUES
       (?, ?, 'SAAS-2026-0001', 79990.00, 'INR', 'paid', '2026-01-15', NOW(), 'Annual Enterprise License'),
       (?, ?, 'SAAS-2026-0002', 29990.00, 'INR', 'pending', '2026-12-30', NULL, 'Annual Starter Renewal')`,
    [horizonId, proPlanId, oakridgeId, starterPlanId]
  );

  // Platform Workspace
  const wsSuper = await upsertWorkspace({
    schoolId: null,
    slug: 'super_admin',
    name: 'Super Admin Control',
    category: 'platform',
    icon: 'ShieldCheck',
    description: 'Unlimited Schools, SaaS Plans, Billing, Global SMTP, Security & Backups',
    sortOrder: 1,
  });

  // Horizon School Workspaces
  const wsSchoolAdmin = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'school_admin',
    name: 'School Admin HQ',
    category: 'platform',
    icon: 'Building2',
    description: 'Campus Overview, Workspaces, Roles, Users & Security',
    sortOrder: 2,
  });
  const wsAcademics = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'academics_exams',
    name: 'Academics & Exams',
    category: 'academic',
    icon: 'GraduationCap',
    description: 'Admissions, Student Lifecycle, Exams, Marks & Certificates',
    sortOrder: 3,
  });
  const wsFinance = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'finance_fees',
    name: 'Finance & Online Fees',
    category: 'finance',
    icon: 'CreditCard',
    description: 'Fee Structures, UPI/Card Checkout, Invoices & Reminders',
    sortOrder: 4,
  });
  const wsBiometric = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'biometric_attendance',
    name: 'Biometric & Attendance',
    category: 'operations',
    icon: 'Fingerprint',
    description: 'ZKTeco ADMS Devices, Auto Sync & Attendance Logs',
    sortOrder: 5,
  });
  const wsTransport = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'transport_gps',
    name: 'Transport & Live GPS',
    category: 'operations',
    icon: 'Navigation',
    description: 'Live Bus GPS Tracking, Routes, Drivers & Safety Alerts',
    sortOrder: 6,
  });
  const wsComm = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'communication_hub',
    name: 'Communication & Parent Hub',
    category: 'communication',
    icon: 'MessageSquareHeart',
    description: 'Email SMTP, SMS, Push Notifications & Parent-Teacher Chat',
    sortOrder: 7,
  });
  const wsHr = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'hr_payroll',
    name: 'HR & Payroll',
    category: 'operations',
    icon: 'Briefcase',
    description: 'Employee Workspaces, Leaves, Attendance & Payroll',
    sortOrder: 8,
  });
  const wsOpsLms = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'operations_lms',
    name: 'LMS, Library, Hostel & Assets',
    category: 'academic',
    icon: 'BookOpenCheck',
    description: 'Online Classes, Library, Hostel Rooms & Barcode Inventory',
    sortOrder: 9,
  });
  const wsReportsAi = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'reports_ai',
    name: 'Reports, Analytics & AI',
    category: 'platform',
    icon: 'Sparkles',
    description: 'Universal Reports (Import/Export/Print) & Python AI Insights',
    sortOrder: 10,
  });
  const wsParent = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'parent_portal',
    name: 'Parent & Student Portal',
    category: 'portal',
    icon: 'Users',
    description: 'Attendance, Homework, Fee Payment, Report Cards & Live Bus ETA',
    sortOrder: 11,
  });
  const wsDriver = await upsertWorkspace({
    schoolId: horizonId,
    slug: 'driver_portal',
    name: 'Driver Live GPS Portal',
    category: 'portal',
    icon: 'Bus',
    description: 'Active Bus Route, Live GPS Telemetry & Student Pickup Alerts',
    sortOrder: 12,
  });

  // Oakridge secondary school admin workspace
  const wsOakAdmin = await upsertWorkspace({
    schoolId: oakridgeId,
    slug: 'school_admin',
    name: 'Oakridge Admin HQ',
    category: 'platform',
    icon: 'Building2',
    description: 'Oakridge STEM Campus Administration',
    sortOrder: 2,
  });

  // Roles
  const superPerms: Record<string, typeof fullPerm> = {};
  for (const key of ALL_MODULE_KEYS) superPerms[key] = { ...fullPerm };

  const roleSuperAdmin = await upsertRoleWithPermissions({
    schoolId: null,
    workspaceId: wsSuper,
    slug: 'super_admin',
    name: 'Super Administrator',
    description: 'Full unrestricted multi-school platform governance',
    isSystem: true,
    permissions: superPerms,
  });

  const schoolAdminPerms: Record<string, typeof fullPerm> = {};
  for (const key of ALL_MODULE_KEYS) {
    if (key !== 'schools' && key !== 'subscriptions') {
      schoolAdminPerms[key] = { ...fullPerm };
    }
  }
  const roleSchoolAdmin = await upsertRoleWithPermissions({
    schoolId: horizonId,
    workspaceId: wsSchoolAdmin,
    slug: 'school_admin',
    name: 'School Principal & Admin',
    description: 'Full campus control across assigned school workspaces',
    isSystem: true,
    permissions: schoolAdminPerms,
  });

  const roleTeacher = await upsertRoleWithPermissions({
    schoolId: horizonId,
    workspaceId: wsAcademics,
    slug: 'teacher_coordinator',
    name: 'Senior Faculty & Academic Lead',
    description: 'Manage academics, exams, attendance, LMS, communication & reports',
    isSystem: true,
    permissions: {
      students: { create: true, view: true, edit: true, manage: true, delete: false, import: true, export: true, print: true },
      exams: { create: true, view: true, edit: true, manage: true, delete: false, import: true, export: true, print: true },
      attendance: { create: true, view: true, edit: true, manage: true, delete: false, import: false, export: true, print: true },
      lms: { create: true, view: true, edit: true, manage: true, delete: true, import: true, export: true, print: true },
      communication: { create: true, view: true, edit: true, manage: false, delete: false, import: false, export: true, print: true },
      reports: { create: true, view: true, edit: true, manage: false, delete: false, import: true, export: true, print: true },
      ai_assistant: { create: true, view: true, edit: false, manage: false, delete: false, import: false, export: true, print: true },
    },
  });

  const roleAccountant = await upsertRoleWithPermissions({
    schoolId: horizonId,
    workspaceId: wsFinance,
    slug: 'finance_officer',
    name: 'Chief Finance & Fee Officer',
    description: 'Manage fee structures, online UPI/card transactions, reminders & financial reports',
    isSystem: true,
    permissions: {
      fees: { ...fullPerm },
      students: { view: true, export: true, print: true },
      communication: { create: true, view: true },
      reports: { ...fullPerm },
      ai_assistant: { create: true, view: true },
    },
  });

  const roleParent = await upsertRoleWithPermissions({
    schoolId: horizonId,
    workspaceId: wsParent,
    slug: 'parent_guardian',
    name: 'Parent & Guardian',
    description: 'View child attendance, pay fees online, view report cards, track bus GPS, message teachers',
    isSystem: true,
    permissions: {
      students: { view: true, print: true },
      fees: { create: true, view: true, export: true, print: true },
      exams: { view: true, print: true },
      attendance: { view: true },
      gps: { view: true },
      communication: { create: true, view: true },
      lms: { view: true },
      reports: { view: true, export: true, print: true },
    },
  });

  const roleDriver = await upsertRoleWithPermissions({
    schoolId: horizonId,
    workspaceId: wsDriver,
    slug: 'fleet_driver',
    name: 'Fleet Driver',
    description: 'Broadcast live GPS telemetry, manage active trips & safety alerts',
    isSystem: true,
    permissions: {
      gps: { create: true, view: true, edit: true, manage: true },
      communication: { create: true, view: true },
    },
  });

  const roleOakAdmin = await upsertRoleWithPermissions({
    schoolId: oakridgeId,
    workspaceId: wsOakAdmin,
    slug: 'school_admin',
    name: 'Oakridge Campus Admin',
    description: 'Administer Oakridge STEM campus',
    isSystem: true,
    permissions: schoolAdminPerms,
  });

  // Generate credentials only for newly created seed accounts.
  const uSuper = await upsertUser({
    schoolId: null,
    userType: 'super_admin',
    fullName: 'Aarav Kulkarni (Platform Owner)',
    email: 'superadmin@multischoolerp.local',
    phone: '+91-90000-00001',
    department: 'Platform Engineering',
    designation: 'Super Admin',
    govId: 'GOV-SUPER-0001',
    emergencyContact: '+91-90000-00099',
  });

  const uPrincipal = await upsertUser({
    schoolId: horizonId,
    userType: 'school_admin',
    fullName: 'Dr. Meera Deshmukh',
    email: 'principal@horizon.local',
    phone: '+91-98201-10001',
    department: 'Administration',
    designation: 'Principal & Director',
    govId: 'PAN-MEERA-9012',
    emergencyContact: '+91-98201-10000',
  });

  const uTeacher = await upsertUser({
    schoolId: horizonId,
    userType: 'teacher',
    fullName: 'Prof. Rohan Verma',
    email: 'rohan.teacher@horizon.local',
    phone: '+91-98201-20002',
    department: 'STEM & Computer Science',
    designation: 'HOD Computer Science',
    govId: 'PAN-ROHAN-4431',
    emergencyContact: '+91-98201-20099',
  });

  const uAccountant = await upsertUser({
    schoolId: horizonId,
    userType: 'staff',
    fullName: 'Neha Joshi',
    email: 'finance@horizon.local',
    phone: '+91-98201-30003',
    department: 'Accounts & Bursar',
    designation: 'Finance Lead',
    govId: 'PAN-NEHA-7721',
    emergencyContact: '+91-98201-30099',
  });

  const uParent = await upsertUser({
    schoolId: horizonId,
    userType: 'parent',
    fullName: 'Priya Sharma (Parent)',
    email: 'parent@horizon.local',
    phone: '+91-98201-40004',
    department: 'Family Guardian',
    designation: 'Parent of Ananya Sharma (Grade 8-A)',
    govId: 'AADHAAR-PRY-8820',
    emergencyContact: '+91-98201-40099',
  });

  const uDriver = await upsertUser({
    schoolId: horizonId,
    userType: 'driver',
    fullName: 'Vikram Singh (Driver)',
    email: 'driver@horizon.local',
    phone: '+91-98201-50005',
    department: 'Fleet Transport',
    designation: 'Senior Bus Captain (Route North-01)',
    govId: 'DL-MH12-20260088',
    emergencyContact: '+91-98201-50099',
  });

  const uOakAdmin = await upsertUser({
    schoolId: oakridgeId,
    userType: 'school_admin',
    fullName: 'Karthik Nair',
    email: 'admin@oakridge.local',
    phone: '+91-98450-60006',
    department: 'Administration',
    designation: 'Campus Director',
    govId: 'PAN-KART-3310',
    emergencyContact: '+91-98450-60099',
  });

  // Bind multiple workspaces per user!
  await bindUserWorkspace({ userId: uSuper, schoolId: null, workspaceId: wsSuper, roleId: roleSuperAdmin, isDefault: true });
  for (const wsId of [wsSchoolAdmin, wsAcademics, wsFinance, wsBiometric, wsTransport, wsComm, wsHr, wsOpsLms, wsReportsAi]) {
    await bindUserWorkspace({ userId: uSuper, schoolId: horizonId, workspaceId: wsId, roleId: roleSuperAdmin, isDefault: false });
  }
  await bindUserWorkspace({ userId: uSuper, schoolId: oakridgeId, workspaceId: wsOakAdmin, roleId: roleSuperAdmin, isDefault: false });

  await bindUserWorkspace({ userId: uPrincipal, schoolId: horizonId, workspaceId: wsSchoolAdmin, roleId: roleSchoolAdmin, isDefault: true });
  for (const wsId of [wsAcademics, wsFinance, wsBiometric, wsTransport, wsComm, wsHr, wsOpsLms, wsReportsAi]) {
    await bindUserWorkspace({ userId: uPrincipal, schoolId: horizonId, workspaceId: wsId, roleId: roleSchoolAdmin, isDefault: false });
  }

  await bindUserWorkspace({ userId: uTeacher, schoolId: horizonId, workspaceId: wsAcademics, roleId: roleTeacher, isDefault: true });
  await bindUserWorkspace({ userId: uTeacher, schoolId: horizonId, workspaceId: wsOpsLms, roleId: roleTeacher, isDefault: false });
  await bindUserWorkspace({ userId: uTeacher, schoolId: horizonId, workspaceId: wsComm, roleId: roleTeacher, isDefault: false });
  await bindUserWorkspace({ userId: uTeacher, schoolId: horizonId, workspaceId: wsReportsAi, roleId: roleTeacher, isDefault: false });

  await bindUserWorkspace({ userId: uAccountant, schoolId: horizonId, workspaceId: wsFinance, roleId: roleAccountant, isDefault: true });
  await bindUserWorkspace({ userId: uAccountant, schoolId: horizonId, workspaceId: wsReportsAi, roleId: roleAccountant, isDefault: false });

  await bindUserWorkspace({ userId: uParent, schoolId: horizonId, workspaceId: wsParent, roleId: roleParent, isDefault: true });
  await bindUserWorkspace({ userId: uDriver, schoolId: horizonId, workspaceId: wsDriver, roleId: roleDriver, isDefault: true });
  await bindUserWorkspace({ userId: uOakAdmin, schoolId: oakridgeId, workspaceId: wsOakAdmin, roleId: roleOakAdmin, isDefault: true });

  // Seed default SMTP configuration (Dev Outbox enabled until live SMTP credentials are provided)
  const smtpExisting = await queryRows<IdRow>(`SELECT id FROM smtp_configs WHERE school_id IS NULL LIMIT 1`);
  if (!smtpExisting[0]) {
    await execResult(
      `INSERT INTO smtp_configs (school_id, host, port, secure, username, password_enc, from_name, from_email, use_dev_outbox, is_active, last_test_status)
       VALUES (NULL, 'smtp.gmail.com', 587, 0, 'notifications@multischoolerp.local', ?, 'Multi-School ERP Mailer', 'noreply@multischoolerp.local', 1, 1, 'Ready (Dev Outbox Active)')`,
      [encryptAES256('')]
    );
  }

  // Sync config/devices.json -> device_registry
  const devicesCfg = loadDevicesConfig();
  const schoolCodeMap = new Map<string, number>([
    ['HORIZON', horizonId],
    ['OAKRIDGE', oakridgeId],
  ]);

  for (const bio of devicesCfg.biometricDevices) {
    const sId = schoolCodeMap.get(bio.schoolCode) ?? horizonId;
    await execResult(
      `INSERT INTO device_registry
       (school_id, device_type, device_code, serial_or_imei, name, vendor, protocol, ip_or_route, port, location_or_vehicle, sync_interval_sec, offline_buffer, enabled, status, last_seen_at)
       VALUES (?, 'biometric', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', NOW())
       ON DUPLICATE KEY UPDATE name = VALUES(name), ip_or_route = VALUES(ip_or_route), port = VALUES(port), location_or_vehicle = VALUES(location_or_vehicle)`,
      [sId, bio.deviceCode, bio.serialNumber, bio.name, bio.vendor, bio.protocol, bio.ipAddress, bio.port, bio.location, bio.autoSyncSeconds, bio.offlineBufferEnabled ? 1 : 0, bio.enabled ? 1 : 0]
    );
  }

  for (const gps of devicesCfg.gpsDevices) {
    const sId = schoolCodeMap.get(gps.schoolCode) ?? horizonId;
    await execResult(
      `INSERT INTO device_registry
       (school_id, device_type, device_code, serial_or_imei, name, vendor, protocol, ip_or_route, port, location_or_vehicle, sync_interval_sec, offline_buffer, enabled, status, last_seen_at)
       VALUES (?, 'gps', ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?, 'online', NOW())
       ON DUPLICATE KEY UPDATE name = VALUES(name), ip_or_route = VALUES(ip_or_route), location_or_vehicle = VALUES(location_or_vehicle)`,
      [sId, gps.deviceCode, gps.imei, gps.name, gps.vendor, gps.protocol, gps.routeCode, gps.vehicleNumber, gps.pingIntervalSeconds, gps.enabled ? 1 : 0]
    );
  }

  // System default settings
  await execResult(
    `INSERT IGNORE INTO system_settings (school_id, setting_key, setting_value, is_encrypted)
     VALUES
       (NULL, 'platform_name', 'Multi School ERP V3.7.0', 0),
       (NULL, 'encryption_standard', 'AES-256-GCM + Scrypt + HS256 JWT', 0),
       (NULL, 'default_language', 'en', 0),
       (NULL, 'backup_schedule_cron', '0 2 * * *', 0)`
  );

  await runPhase3Seed();
  await runPhase4Seed();
  await runPhase5Seed();
  await runWebsitesSeed();
  await ensureInitialDeveloperKeyAndInstallState();
}

const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('/db/seed.ts');
if (isDirectRun) {
  runSeed()
    .then(() => {
      console.log('Seed completed cleanly.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

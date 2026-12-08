import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { execResult, queryRows, withTransaction } from '../db/pool.js';
import { requirePermission } from '../security/rbac.js';

const InventorySchema = z.object({
  itemCode: z.string().min(2).max(48),
  barcode: z.string().min(4).max(64),
  name: z.string().min(2).max(160),
  category: z.enum(['IT & Smartboard', 'Science Lab', 'Sports & Playground', 'Furniture', 'Library Asset', 'Maintenance']).default('IT & Smartboard'),
  quantity: z.coerce.number().int().min(0),
  minStock: z.coerce.number().int().min(0).default(2),
  unitCost: z.coerce.number().min(0).default(0),
  location: z.string().min(2).max(140),
  conditionStatus: z.enum(['good', 'maintenance_due', 'under_repair', 'retired']).default('good'),
});

const BookSchema = z.object({
  isbn: z.string().min(4).max(48),
  title: z.string().min(2).max(180),
  author: z.string().min(2).max(140),
  category: z.string().min(2).max(80),
  totalCopies: z.coerce.number().int().min(1),
  shelfLocation: z.string().default('A-101'),
});

const IssueBookSchema = z.object({
  bookId: z.coerce.number().int().positive(),
  borrowerName: z.string().min(2).max(160),
  borrowerRef: z.string().min(2).max(64),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const HostelRoomSchema = z.object({
  buildingName: z.string().min(2).max(120),
  roomNo: z.string().min(1).max(32),
  roomType: z.enum(['AC Twin', 'Standard Quad', 'Dormitory']).default('AC Twin'),
  capacity: z.coerce.number().int().min(1).max(20),
  annualFee: z.coerce.number().min(0),
  wardenName: z.string().min(2).max(140),
});

const LmsMaterialSchema = z.object({
  className: z.string().min(1).max(40),
  subjectName: z.string().min(1).max(100),
  title: z.string().min(2).max(180),
  materialType: z.enum(['PDF Notes', 'Video Lecture', 'Assignment', 'Live Class']).default('PDF Notes'),
  resourceUrl: z.string().min(4).max(255),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  instructorName: z.string().min(2).max(140),
  description: z.string().max(1000).optional().nullable(),
});

export async function operationsRoutes(app: FastifyInstance): Promise<void> {
  // --- INVENTORY & ASSETS W/ BARCODE ---
  app.get('/api/v1/inventory', { preHandler: requirePermission('inventory', 'view') }, async (req, reply) => {
    const items =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM inventory_items ORDER BY id DESC`)
        : await queryRows<RowDataPacket>(`SELECT * FROM inventory_items WHERE school_id = ? ORDER BY id DESC`, [req.auth!.schoolId ?? 0]);
    return reply.send({ items });
  });

  app.post('/api/v1/inventory', { preHandler: requirePermission('inventory', 'create') }, async (req, reply) => {
    const parsed = InventorySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid inventory payload' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const res = await execResult(
      `INSERT INTO inventory_items (school_id, item_code, barcode, name, category, quantity, min_stock, unit_cost, location, condition_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, d.itemCode.toUpperCase(), d.barcode, d.name, d.category, d.quantity, d.minStock, d.unitCost, d.location, d.conditionStatus]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM inventory_items WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ item: rows[0] });
  });

  app.patch('/api/v1/inventory/:id/manage', { preHandler: requirePermission('inventory', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const parsed = z.object({ quantity: z.coerce.number().int().min(0).optional(), conditionStatus: z.enum(['good', 'maintenance_due', 'under_repair', 'retired']).optional() }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid manage update' });
    await execResult(
      `UPDATE inventory_items SET quantity = COALESCE(?, quantity), condition_status = COALESCE(?, condition_status) WHERE id = ?`,
      [parsed.data.quantity ?? null, parsed.data.conditionStatus ?? null, id]
    );
    return reply.send({ success: true });
  });

  app.delete('/api/v1/inventory/:id', { preHandler: requirePermission('inventory', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM inventory_items WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });

  // --- LIBRARY MANAGEMENT ---
  app.get('/api/v1/library', { preHandler: requirePermission('library', 'view') }, async (req, reply) => {
    const isSuper = req.auth!.userType === 'super_admin';
    const schoolId = req.auth!.schoolId ?? 0;
    const books = isSuper
      ? await queryRows<RowDataPacket>(`SELECT * FROM library_books ORDER BY id DESC`)
      : await queryRows<RowDataPacket>(`SELECT * FROM library_books WHERE school_id = ? ORDER BY id DESC`, [schoolId]);
    const issues = isSuper
      ? await queryRows<RowDataPacket>(`SELECT li.*, b.title AS book_title, b.isbn FROM library_issues li JOIN library_books b ON b.id = li.book_id ORDER BY li.id DESC`)
      : await queryRows<RowDataPacket>(`SELECT li.*, b.title AS book_title, b.isbn FROM library_issues li JOIN library_books b ON b.id = li.book_id WHERE li.school_id = ? ORDER BY li.id DESC`, [schoolId]);
    return reply.send({ books, issues });
  });

  app.post('/api/v1/library/books', { preHandler: requirePermission('library', 'create') }, async (req, reply) => {
    const parsed = BookSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid book payload' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const res = await execResult(
      `INSERT INTO library_books (school_id, isbn, title, author, category, total_copies, available_copies, shelf_location)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, d.isbn, d.title, d.author, d.category, d.totalCopies, d.totalCopies, d.shelfLocation]
    );
    return reply.code(201).send({ id: res.insertId });
  });

  app.post('/api/v1/library/issue', { preHandler: requirePermission('library', 'manage') }, async (req, reply) => {
    const parsed = IssueBookSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid issue payload' });
    const d = parsed.data;
    const bookRows = await queryRows<RowDataPacket>(`SELECT * FROM library_books WHERE id = ? LIMIT 1`, [d.bookId]);
    const book = bookRows[0];
    if (!book || Number(book.available_copies) < 1) {
      return reply.code(400).send({ error: 'Book unavailable for issue' });
    }
    const issueId = await withTransaction(async (conn) => {
      await conn.execute(`UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ?`, [d.bookId]);
      const [res] = await conn.execute(
        `INSERT INTO library_issues (school_id, book_id, borrower_name, borrower_ref, issue_date, due_date, status)
         VALUES (?, ?, ?, ?, CURDATE(), ?, 'issued')`,
        [book.school_id, d.bookId, d.borrowerName, d.borrowerRef, d.dueDate]
      );
      return (res as { insertId: number }).insertId;
    });
    return reply.code(201).send({ id: issueId });
  });

  app.patch('/api/v1/library/issues/:id/return', { preHandler: requirePermission('library', 'manage') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const issueRows = await queryRows<RowDataPacket>(`SELECT * FROM library_issues WHERE id = ? LIMIT 1`, [id]);
    const issue = issueRows[0];
    if (!issue || issue.status === 'returned') return reply.code(400).send({ error: 'Already returned or not found' });

    await withTransaction(async (conn) => {
      await conn.execute(`UPDATE library_issues SET status = 'returned', return_date = CURDATE() WHERE id = ?`, [id]);
      await conn.execute(`UPDATE library_books SET available_copies = available_copies + 1 WHERE id = ?`, [issue.book_id]);
    });
    return reply.send({ returned: true });
  });

  // --- HOSTEL MANAGEMENT ---
  app.get('/api/v1/hostel', { preHandler: requirePermission('hostel', 'view') }, async (req, reply) => {
    const isSuper = req.auth!.userType === 'super_admin';
    const schoolId = req.auth!.schoolId ?? 0;
    const rooms = isSuper
      ? await queryRows<RowDataPacket>(`SELECT * FROM hostel_rooms ORDER BY id ASC`)
      : await queryRows<RowDataPacket>(`SELECT * FROM hostel_rooms WHERE school_id = ? ORDER BY id ASC`, [schoolId]);
    const allotments = isSuper
      ? await queryRows<RowDataPacket>(`SELECT ha.*, hr.building_name, hr.room_no, st.full_name AS student_name FROM hostel_allotments ha JOIN hostel_rooms hr ON hr.id = ha.room_id JOIN students st ON st.id = ha.student_id ORDER BY ha.id DESC`)
      : await queryRows<RowDataPacket>(`SELECT ha.*, hr.building_name, hr.room_no, st.full_name AS student_name FROM hostel_allotments ha JOIN hostel_rooms hr ON hr.id = ha.room_id JOIN students st ON st.id = ha.student_id WHERE ha.school_id = ? ORDER BY ha.id DESC`, [schoolId]);
    return reply.send({ rooms, allotments });
  });

  app.post('/api/v1/hostel/rooms', { preHandler: requirePermission('hostel', 'create') }, async (req, reply) => {
    const parsed = HostelRoomSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid hostel room payload' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const res = await execResult(
      `INSERT INTO hostel_rooms (school_id, building_name, room_no, room_type, capacity, annual_fee, warden_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, d.buildingName, d.roomNo, d.roomType, d.capacity, d.annualFee, d.wardenName]
    );
    return reply.code(201).send({ id: res.insertId });
  });

  // --- LMS & ONLINE CLASSES ---
  app.get('/api/v1/lms/materials', { preHandler: requirePermission('lms', 'view') }, async (req, reply) => {
    const rows =
      req.auth!.userType === 'super_admin'
        ? await queryRows<RowDataPacket>(`SELECT * FROM lms_materials ORDER BY id DESC`)
        : await queryRows<RowDataPacket>(`SELECT * FROM lms_materials WHERE school_id = ? ORDER BY id DESC`, [req.auth!.schoolId ?? 0]);
    return reply.send({ materials: rows });
  });

  app.post('/api/v1/lms/materials', { preHandler: requirePermission('lms', 'create') }, async (req, reply) => {
    const parsed = LmsMaterialSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid LMS material' });
    const d = parsed.data;
    const schoolId = req.auth!.schoolId ?? 1;
    const res = await execResult(
      `INSERT INTO lms_materials (school_id, class_name, subject_name, title, material_type, resource_url, due_date, instructor_name, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [schoolId, d.className, d.subjectName, d.title, d.materialType, d.resourceUrl, d.dueDate ?? null, d.instructorName, d.description ?? null]
    );
    const rows = await queryRows<RowDataPacket>(`SELECT * FROM lms_materials WHERE id = ?`, [res.insertId]);
    return reply.code(201).send({ material: rows[0] });
  });

  app.delete('/api/v1/lms/materials/:id', { preHandler: requirePermission('lms', 'delete') }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    await execResult(`DELETE FROM lms_materials WHERE id = ?`, [id]);
    return reply.send({ deleted: true });
  });
}

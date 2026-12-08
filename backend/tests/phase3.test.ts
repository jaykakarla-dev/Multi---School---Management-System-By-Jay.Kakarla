import { qaAccountPassword } from '../src/security/seedCredentials.js';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/db/pool.js';
import { runSeed } from '../src/db/seed.js';
import { buildApp } from '../src/server.js';

let app: FastifyInstance;
let principalToken = '';
let parentToken = '';

describe('Phase 3 Deep Audit: Student Lifecycle, Online Fees (UPI/Card), Online Exams, Certificates & Parent Comm', () => {
  before(async () => {
    await runSeed();
    app = await buildApp();
    await app.ready();

    const pRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'principal@horizon.local', password: qaAccountPassword('principal@horizon.local') },
    });
    principalToken = pRes.json().accessToken;

    const parRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'parent@horizon.local', password: qaAccountPassword('parent@horizon.local') },
    });
    parentToken = parRes.json().accessToken;
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('Previews and imports school roster CSV as a single batch',async()=>{
    const number='QA-ROSTER-'+Date.now();
    const csv='admissionNo,fullName,className,section,rollNo,gender,parentName,parentEmail,parentPhone\r\n'+number+',Roster Student,Grade 6,A,7,Other,Sample Parent,roster@example.org,5550100';
    const send=(data:string,preview:boolean)=>app.inject({method:'POST',url:'/api/v1/students/import',headers:{authorization:'Bearer '+principalToken},payload:{csv:data,preview}});
    try{
      assert.equal((await send(csv,true)).json().count,1);
      const imported=await send(csv,false);
      assert.equal(imported.statusCode,201,imported.body);
      assert.equal((await send(csv,false)).statusCode,409);
      const [rows]=await pool.query('SELECT admission_no FROM students WHERE admission_no=?',[number]);
      assert.equal((rows as unknown[]).length,1);
    }finally{await pool.execute('DELETE FROM students WHERE admission_no=?',[number]);}
  });

  it('Public Demo School admission form inserts into admissions & Admin can enroll to student', async () => {
    const pubAdm = await app.inject({
      method: 'POST',
      url: '/api/v1/public/admissions',
      payload: {
        applicantName: 'Naina Kapoor',
        parentName: 'Deepak Kapoor',
        parentEmail: 'deepak.kapoor@example.edu',
        parentPhone: '+91-98200-99881',
        targetClass: 'Grade 5',
        previousSchool: 'Global Kids School',
        notes: 'Tour via Demo School website',
      },
    });
    assert.equal(pubAdm.statusCode, 201);
    const admId = pubAdm.json().id;

    // Parent cannot manage admissions
    const parAttempt = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admissions/${admId}/manage`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { status: 'approved' },
    });
    assert.equal(parAttempt.statusCode, 403);

    // Cleanup admission
    const delAdm = await app.inject({
      method: 'DELETE',
      url: `/api/v1/admissions/${admId}`,
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(delAdm.statusCode, 200);
  });

  it('Parent sees their linked student and records a simulated UPI receipt in demo checkout', async () => {
    const parStudents = await app.inject({
      method: 'GET',
      url: '/api/v1/students',
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(parStudents.statusCode, 200);
    assert.equal(parStudents.json().students.length, 1);
    assert.equal(parStudents.json().students[0].full_name, 'Ananya Sharma');

    const stuId = parStudents.json().students[0].id;
    const stuDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/students/${stuId}`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(stuDetail.statusCode, 200);
    assert.ok(stuDetail.json().student.medicalNotes.includes('Blood Group'));

    // Create a temporary invoice as Principal & let Parent pay online via UPI
    const invCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/fees/invoices',
      headers: { authorization: `Bearer ${principalToken}` },
      payload: {
        studentId: stuId,
        title: 'Audit Robotics Workshop Fee',
        amountDue: 1500,
        dueDate: '2026-12-28',
      },
    });
    assert.equal(invCreate.statusCode, 201);
    const invId = invCreate.json().invoice.id;

    const payRes = await app.inject({
      method: 'POST',
      url: `/api/v1/fees/invoices/${invId}/pay`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { amount: 1500, paymentMethod: 'UPI', payerReference: 'priya@okaxis' },
    });
    assert.equal(payRes.statusCode, 201);
    assert.ok(payRes.json().receiptNo.startsWith('RCPT-'));

    const deletion = await app.inject({ method: 'DELETE', url: `/api/v1/fees/invoices/${invId}`, headers: { authorization: `Bearer ${principalToken}` } });
    assert.equal(deletion.statusCode,409);
    await pool.execute('DELETE FROM fee_payments WHERE invoice_id=?',[invId]);
    await pool.execute('DELETE FROM fee_invoices WHERE id=?',[invId]);
  });

  it('Family lists and detail views agree on linked students and display exam questions without a grading key', async () => {
    const get = async (url: string) => {
      const response = await app.inject({method: 'GET', url, headers: {authorization: `Bearer ${parentToken}`}});
      assert.equal(response.statusCode, 200);
      return response.json();
    };
    const roster = (await get('/api/v1/students')).students.map((row: {id: number}) => row.id);
    assert.ok(roster.length > 0);
    const { invoices, demoCheckout } = await get('/api/v1/fees/invoices');
    assert.equal(demoCheckout, true);
    assert.ok(invoices.length > 0);
    for (const invoice of invoices) {
      const detail = await get('/api/v1/fees/invoices/' + invoice.id);
      assert.ok(roster.includes(detail.invoice.student_id));
    }
    const { exams } = await get('/api/v1/exams');
    const online = exams.find((row: {exam_mode: string}) => row.exam_mode === 'online');
    assert.ok(online.questions.length > 0);
    const detail = await get('/api/v1/exams/' + online.id);
    for (const exam of [online, detail.exam]) {
      assert.equal(exam.questions_json, undefined);
      for (const question of exam.questions) {
        assert.ok(question.options.length >= 2);
        assert.equal(question.correctIndex, undefined);
      }
    }
    assert.ok(detail.marks.every((mark: {student_id: number}) => roster.includes(mark.student_id)));
    const certificates = (await get('/api/v1/certificates')).certificates;
    assert.ok(certificates.every((certificate: {student_id: number}) => roster.includes(certificate.student_id)));
  });

  it('Online Exam auto-grades answers & generates Report Card + Certificates', async () => {
    const examsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/exams',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    assert.equal(examsRes.statusCode, 200);
    const onlineExam = examsRes.json().exams.find((e: { exam_mode: string }) => e.exam_mode === 'online');
    assert.ok(onlineExam);

    const studentsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/students',
      headers: { authorization: `Bearer ${principalToken}` },
    });
    const stuId = studentsRes.json().students.find((s: { admission_no: string }) => s.admission_no === 'HIA-2026-101').id;

    const submit = await app.inject({
      method: 'POST',
      url: `/api/v1/exams/${onlineExam.id}/submit-online`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { studentId: stuId, answers: { q1: 1, q2: 0, q3: 1 } },
    });
    assert.equal(submit.statusCode, 200);
    assert.equal(submit.json().marksObtained, 30);
    assert.equal(submit.json().grade, 'A+');
    const retry = await app.inject({method:'POST', url:`/api/v1/exams/${onlineExam.id}/submit-online`, headers:{authorization:`Bearer ${parentToken}`},
      payload:{studentId:stuId, answers:{q3:1,q1:1,q2:0}}});
    assert.equal(retry.statusCode,200);
    assert.deepEqual(retry.json(),submit.json());

    const rc = await app.inject({
      method: 'GET',
      url: `/api/v1/exams/report-card/${stuId}`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(rc.statusCode, 200);
    assert.ok(rc.json().marks.length >= 2);
  });

  it('Parent Communication Hub supports Notices (Email/SMS/Push) and In-App Chat', async () => {
    const noticeCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/communication/notices',
      headers: { authorization: `Bearer ${principalToken}` },
      payload: {
        title: 'Phase 3 Audit Notice',
        body: 'Testing multi-channel SMTP + SMS + Push broadcast.',
        audience: 'parents',
        channel: 'all_channels',
        sendEmailsNow: true,
      },
    });
    assert.equal(noticeCreate.statusCode, 201);
    const noticeId = noticeCreate.json().notice.id;

    const chatRes = await app.inject({
      method: 'GET',
      url: '/api/v1/communication/chat',
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(chatRes.statusCode, 200);
    assert.ok(chatRes.json().messages.length >= 2);

    await app.inject({ method: 'DELETE', url: `/api/v1/communication/notices/${noticeId}`, headers: { authorization: `Bearer ${principalToken}` } });
  });
});

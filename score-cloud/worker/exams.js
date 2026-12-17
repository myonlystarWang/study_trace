function calcRate(score, fullScore) {
  if (score === null || score === undefined || fullScore === null || fullScore === undefined || fullScore <= 0) {
    return null;
  }
  return Math.round((Number(score) / Number(fullScore)) * 1000) / 10;
}

function toNullableNumber(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toNullableInt(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function listSubjects(db) {
  const { results } = await db
    .prepare('SELECT id, name, full_score, sort_order FROM subjects ORDER BY sort_order ASC, id ASC')
    .all();
  return (results || []).map((r) => ({
    id: r.id,
    name: r.name,
    full_score: Number(r.full_score),
    sort_order: Number(r.sort_order)
  }));
}

export async function listExams(db) {
  const subjects = await listSubjects(db);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const { results: examRows } = await db
    .prepare(
      `SELECT id, title, exam_type, exam_date, total_score, total_full_score,
              class_rank, grade_rank, remarks, created_at, updated_at
       FROM exam_records
       ORDER BY exam_date DESC, id DESC`
    )
    .all();

  const { results: scoreRows } = await db
    .prepare(
      `SELECT id, exam_id, subject_id, score, full_score, class_average,
              class_rank, grade_rank, is_absent
       FROM exam_scores
       ORDER BY id ASC`
    )
    .all();

  const scoresByExam = new Map();
  for (const s of scoreRows || []) {
    const sub = subjectMap.get(s.subject_id);
    const isAbsent = Boolean(s.is_absent);
    const scoreVal = isAbsent || s.score === null ? null : Number(s.score);
    const fullVal = Number(s.full_score);
    const item = {
      id: s.id,
      subject_id: s.subject_id,
      subject_name: sub ? sub.name : `科目${s.subject_id}`,
      sort_order: sub ? sub.sort_order : 999,
      score: scoreVal,
      full_score: fullVal,
      rate: isAbsent ? null : calcRate(scoreVal, fullVal),
      class_average: s.class_average === null ? null : Number(s.class_average),
      class_rank: s.class_rank === null ? null : Number(s.class_rank),
      grade_rank: s.grade_rank === null ? null : Number(s.grade_rank),
      is_absent: isAbsent
    };
    if (!scoresByExam.has(s.exam_id)) scoresByExam.set(s.exam_id, []);
    scoresByExam.get(s.exam_id).push(item);
  }

  for (const list of scoresByExam.values()) {
    list.sort((a, b) => a.sort_order - b.sort_order || a.subject_id - b.subject_id);
  }

  return (examRows || []).map((ex) => {
    const scores = scoresByExam.get(ex.id) || [];
    const totalScore = ex.total_score === null ? null : Number(ex.total_score);
    const totalFull = ex.total_full_score === null ? null : Number(ex.total_full_score);
    return {
      id: ex.id,
      title: ex.title,
      exam_type: ex.exam_type || '月考',
      exam_date: ex.exam_date,
      total_score: totalScore,
      total_full_score: totalFull,
      rate: calcRate(totalScore, totalFull),
      class_rank: ex.class_rank === null ? null : Number(ex.class_rank),
      grade_rank: ex.grade_rank === null ? null : Number(ex.grade_rank),
      remarks: ex.remarks || '',
      subject_count: scores.length,
      absent_count: scores.filter((s) => s.is_absent).length,
      scores,
      created_at: ex.created_at,
      updated_at: ex.updated_at
    };
  });
}

export async function getExamById(db, examId) {
  const exams = await listExams(db);
  return exams.find((e) => e.id === Number(examId)) || null;
}

export async function recalculateExamTotal(db, examId) {
  const { results } = await db
    .prepare('SELECT score, full_score, is_absent FROM exam_scores WHERE exam_id = ?')
    .bind(examId)
    .all();

  let totalScore = 0;
  let totalFull = 0;
  let validCount = 0;
  for (const row of results || []) {
    if (!row.is_absent && row.score !== null && row.score !== undefined) {
      totalScore += Number(row.score);
      totalFull += Number(row.full_score);
      validCount += 1;
    }
  }

  const finalScore = validCount > 0 ? Math.round(totalScore * 10) / 10 : null;
  const finalFull = validCount > 0 ? Math.round(totalFull * 10) / 10 : null;

  await db
    .prepare(
      `UPDATE exam_records
       SET total_score = ?, total_full_score = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(finalScore, finalFull, examId)
    .run();
}

export async function createExam(db, body) {
  const title = String(body.title || '').trim();
  const examType = String(body.exam_type || '月考').trim() || '月考';
  const examDate = String(body.exam_date || '').trim() || new Date().toISOString().slice(0, 10);
  const classRank = toNullableInt(body.class_rank);
  const gradeRank = toNullableInt(body.grade_rank);
  const remarks = String(body.remarks || '').trim();

  if (!title) {
    throw new Error('请填写考试名称');
  }

  const insertRes = await db
    .prepare(
      `INSERT INTO exam_records (title, exam_type, exam_date, class_rank, grade_rank, remarks)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(title, examType, examDate, classRank, gradeRank, remarks)
    .run();

  const examId = insertRes.meta.last_row_id;
  const scores = Array.isArray(body.scores) ? body.scores : [];

  for (const s of scores) {
    const subjectId = Number(s.subject_id);
    if (!Number.isFinite(subjectId)) continue;
    const isAbsent = s.is_absent ? 1 : 0;
    const scoreVal = isAbsent ? null : toNullableNumber(s.score);
    if (!isAbsent && scoreVal === null) continue;
    const fullScore = toNullableNumber(s.full_score) ?? 100;
    const classAvg = toNullableNumber(s.class_average);
    const subClassRank = toNullableInt(s.class_rank);
    const subGradeRank = toNullableInt(s.grade_rank);

    await db
      .prepare(
        `INSERT INTO exam_scores (exam_id, subject_id, score, full_score, class_average, class_rank, grade_rank, is_absent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(exam_id, subject_id) DO UPDATE SET
           score = excluded.score,
           full_score = excluded.full_score,
           class_average = excluded.class_average,
           class_rank = excluded.class_rank,
           grade_rank = excluded.grade_rank,
           is_absent = excluded.is_absent`
      )
      .bind(examId, subjectId, scoreVal, fullScore, classAvg, subClassRank, subGradeRank, isAbsent)
      .run();
  }

  await recalculateExamTotal(db, examId);
  return getExamById(db, examId);
}

export async function updateExam(db, examId, body) {
  const existing = await getExamById(db, examId);
  if (!existing) return null;

  const title = String(body.title ?? existing.title).trim() || existing.title;
  const examType = String(body.exam_type ?? existing.exam_type).trim() || '月考';
  const examDate = String(body.exam_date ?? existing.exam_date).trim() || existing.exam_date;
  const classRank = body.class_rank !== undefined ? toNullableInt(body.class_rank) : existing.class_rank;
  const gradeRank = body.grade_rank !== undefined ? toNullableInt(body.grade_rank) : existing.grade_rank;
  const remarks = body.remarks !== undefined ? String(body.remarks || '').trim() : existing.remarks;

  await db
    .prepare(
      `UPDATE exam_records
       SET title = ?, exam_type = ?, exam_date = ?, class_rank = ?, grade_rank = ?, remarks = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(title, examType, examDate, classRank, gradeRank, remarks, examId)
    .run();

  if (Array.isArray(body.scores)) {
    await db.prepare('DELETE FROM exam_scores WHERE exam_id = ?').bind(examId).run();
    for (const s of body.scores) {
      const subjectId = Number(s.subject_id);
      if (!Number.isFinite(subjectId)) continue;
      const isAbsent = s.is_absent ? 1 : 0;
      const scoreVal = isAbsent ? null : toNullableNumber(s.score);
      if (!isAbsent && scoreVal === null) continue;
      const fullScore = toNullableNumber(s.full_score) ?? 100;
      const classAvg = toNullableNumber(s.class_average);
      const subClassRank = toNullableInt(s.class_rank);
      const subGradeRank = toNullableInt(s.grade_rank);

      await db
        .prepare(
          `INSERT INTO exam_scores (exam_id, subject_id, score, full_score, class_average, class_rank, grade_rank, is_absent)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(examId, subjectId, scoreVal, fullScore, classAvg, subClassRank, subGradeRank, isAbsent)
        .run();
    }
  }

  await recalculateExamTotal(db, examId);
  return getExamById(db, examId);
}

export async function upsertSingleSubjectScore(db, examId, body) {
  const existing = await getExamById(db, examId);
  if (!existing) return null;

  const subjectId = Number(body.subject_id);
  if (!Number.isFinite(subjectId)) {
    throw new Error('请选择有效科目');
  }

  const isAbsent = body.is_absent ? 1 : 0;
  const scoreVal = isAbsent ? null : toNullableNumber(body.score);
  if (!isAbsent && scoreVal === null) {
    throw new Error('请填写分数或勾选缺考');
  }
  const fullScore = toNullableNumber(body.full_score) ?? 100;
  const classAvg = toNullableNumber(body.class_average);
  const subClassRank = toNullableInt(body.class_rank);
  const subGradeRank = toNullableInt(body.grade_rank);

  await db
    .prepare(
      `INSERT INTO exam_scores (exam_id, subject_id, score, full_score, class_average, class_rank, grade_rank, is_absent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(exam_id, subject_id) DO UPDATE SET
         score = excluded.score,
         full_score = excluded.full_score,
         class_average = excluded.class_average,
         class_rank = excluded.class_rank,
         grade_rank = excluded.grade_rank,
         is_absent = excluded.is_absent`
    )
    .bind(examId, subjectId, scoreVal, fullScore, classAvg, subClassRank, subGradeRank, isAbsent)
    .run();

  await recalculateExamTotal(db, examId);
  return getExamById(db, examId);
}

export async function deleteExam(db, examId) {
  await db.prepare('DELETE FROM exam_scores WHERE exam_id = ?').bind(examId).run();
  const res = await db.prepare('DELETE FROM exam_records WHERE id = ?').bind(examId).run();
  return (res.meta?.changes || 0) > 0;
}

export async function createSubject(db, body) {
  const name = String(body.name || '').trim();
  const fullScore = toNullableNumber(body.full_score) ?? 100;
  if (!name) throw new Error('请输入科目名称');
  if (fullScore <= 0) throw new Error('满分需大于 0');

  const maxRow = await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM subjects').first();
  const sortOrder = Number(maxRow?.m ?? 0) + 1;

  const res = await db
    .prepare('INSERT INTO subjects (name, full_score, sort_order) VALUES (?, ?, ?)')
    .bind(name, fullScore, sortOrder)
    .run();
  return { id: res.meta.last_row_id, name, full_score: fullScore, sort_order: sortOrder };
}

export async function updateSubject(db, subjectId, body) {
  const row = await db.prepare('SELECT id, name, full_score, sort_order FROM subjects WHERE id = ?').bind(subjectId).first();
  if (!row) return null;
  const name = String(body.name ?? row.name).trim() || row.name;
  const fullScore = toNullableNumber(body.full_score) ?? Number(row.full_score);
  const sortOrder = body.sort_order !== undefined ? Number(body.sort_order) : Number(row.sort_order);

  await db
    .prepare('UPDATE subjects SET name = ?, full_score = ?, sort_order = ? WHERE id = ?')
    .bind(name, fullScore, sortOrder, subjectId)
    .run();
  return { id: Number(subjectId), name, full_score: fullScore, sort_order: sortOrder };
}

export async function deleteSubject(db, subjectId) {
  const used = await db.prepare('SELECT COUNT(*) AS c FROM exam_scores WHERE subject_id = ?').bind(subjectId).first();
  if (Number(used?.c || 0) > 0) {
    throw new Error('该科目已有历史成绩记录，暂不支持删除');
  }
  const res = await db.prepare('DELETE FROM subjects WHERE id = ?').bind(subjectId).run();
  return (res.meta?.changes || 0) > 0;
}

export function buildAnalytics(subjects, examsDesc) {
  const examsAsc = [...examsDesc].reverse();

  const totalSeries = examsAsc.map((ex) => ({
    exam_id: ex.id,
    title: ex.title,
    exam_type: ex.exam_type,
    exam_date: ex.exam_date,
    score: ex.total_score,
    full_score: ex.total_full_score,
    rate: ex.rate,
    class_rank: ex.class_rank,
    grade_rank: ex.grade_rank,
    subject_count: ex.subject_count
  }));

  const bySubject = {};
  for (const sub of subjects) {
    const points = [];
    for (const ex of examsAsc) {
      const hit = ex.scores.find((s) => s.subject_id === sub.id);
      if (!hit || hit.is_absent) continue;
      points.push({
        exam_id: ex.id,
        title: ex.title,
        exam_type: ex.exam_type,
        exam_date: ex.exam_date,
        score: hit.score,
        full_score: hit.full_score,
        rate: hit.rate,
        class_rank: hit.class_rank,
        grade_rank: hit.grade_rank
      });
    }
    bySubject[sub.id] = points;
  }

  // Radar: latest valid record per subject so partial new exams still show a complete profile
  const radarIndicators = [];
  const radarRates = [];
  const radarDetails = [];
  for (const sub of subjects) {
    const pts = bySubject[sub.id] || [];
    const latest = pts.length > 0 ? pts[pts.length - 1] : null;
    radarIndicators.push({ name: sub.name, max: 100 });
    radarRates.push(latest && latest.rate !== null ? latest.rate : 0);
    radarDetails.push({
      subject_id: sub.id,
      subject_name: sub.name,
      score: latest ? latest.score : null,
      full_score: latest ? latest.full_score : sub.full_score,
      rate: latest ? latest.rate : null,
      class_rank: latest ? latest.class_rank : null,
      grade_rank: latest ? latest.grade_rank : null,
      exam_title: latest ? latest.title : null,
      exam_date: latest ? latest.exam_date : null
    });
  }

  // Pure score-based weak subject diagnostics
  const weakSubjects = [];
  for (const sub of subjects) {
    const pts = bySubject[sub.id] || [];
    if (pts.length === 0) continue;
    const latest = pts[pts.length - 1];
    const prev = pts.length >= 2 ? pts[pts.length - 2] : null;
    const reasons = [];

    if (latest.rate !== null && latest.rate < 72) {
      reasons.push(`最近得分率 ${latest.rate}%（${latest.score}/${latest.full_score}）`);
    }
    if (prev && latest.rate !== null && prev.rate !== null && prev.rate - latest.rate >= 8) {
      const drop = Math.round((prev.rate - latest.rate) * 10) / 10;
      reasons.push(`较上次得分率下降 ${drop}%`);
    }
    if (prev && latest.grade_rank && prev.grade_rank && latest.grade_rank - prev.grade_rank >= 20) {
      reasons.push(`校次下滑 ${latest.grade_rank - prev.grade_rank} 名`);
    }

    if (reasons.length > 0) {
      weakSubjects.push({
        subject_id: sub.id,
        subject_name: sub.name,
        latest_rate: latest.rate,
        latest_score: latest.score,
        latest_full_score: latest.full_score,
        latest_grade_rank: latest.grade_rank,
        reason: reasons.join('，')
      });
    }
  }

  weakSubjects.sort((a, b) => (a.latest_rate ?? 100) - (b.latest_rate ?? 100));

  return {
    trends: {
      total: totalSeries,
      by_subject: bySubject
    },
    radar: {
      indicators: radarIndicators,
      values: radarRates,
      details: radarDetails
    },
    weak_subjects: weakSubjects
  };
}

export function buildCsvExport(examsDesc) {
  const headers = [
    '考试日期',
    '考试名称',
    '考试类型',
    '科目',
    '得分',
    '满分',
    '得分率(%)',
    '单科班次',
    '单科校次',
    '是否缺考',
    '总分',
    '总满分',
    '总分班次',
    '总分校次'
  ];
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.join(',')];
  for (const ex of examsDesc) {
    if (!ex.scores.length) {
      lines.push(
        [
          ex.exam_date,
          ex.title,
          ex.exam_type,
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          ex.total_score,
          ex.total_full_score,
          ex.class_rank,
          ex.grade_rank
        ]
          .map(esc)
          .join(',')
      );
      continue;
    }
    for (const s of ex.scores) {
      lines.push(
        [
          ex.exam_date,
          ex.title,
          ex.exam_type,
          s.subject_name,
          s.score,
          s.full_score,
          s.rate,
          s.class_rank,
          s.grade_rank,
          s.is_absent ? '是' : '否',
          ex.total_score,
          ex.total_full_score,
          ex.class_rank,
          ex.grade_rank
        ]
          .map(esc)
          .join(',')
      );
    }
  }
  return '\uFEFF' + lines.join('\r\n');
}

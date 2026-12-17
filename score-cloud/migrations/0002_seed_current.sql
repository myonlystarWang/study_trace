-- 从原本地 study_trace.db 无损迁移的 7 个学科与 3 场考试（13 条成绩明细）
INSERT OR IGNORE INTO subjects (id, name, full_score, sort_order) VALUES
  (2, '语文', 120.0, 0),
  (1, '数学', 120.0, 1),
  (3, '英语', 120.0, 3),
  (4, '道法', 80.0, 4),
  (5, '历史', 60.0, 5),
  (6, '地理', 60.0, 6),
  (7, '生物', 60.0, 7);

INSERT OR IGNORE INTO exam_records (id, title, exam_type, exam_date, total_score, total_full_score, class_rank, grade_rank, remarks) VALUES
  (1, '初一第一次月考（9月）', '月考', '2026-09-28', 380.0, 500.0, 41, 104, ''),
  (2, '初一上学期期中考试', '期中', '2026-11-13', 518.5, 620.0, 35, 79, ''),
  (3, '初一上学期第二次月考（12月）', '月考', '2026-12-15', 108.0, 120.0, NULL, NULL, '');

INSERT OR IGNORE INTO exam_scores (exam_id, subject_id, score, full_score, class_average, class_rank, grade_rank, is_absent) VALUES
  (1, 1, 97.0, 120.0, NULL, 30, 63, 0),
  (1, 2, 88.0, 120.0, NULL, 43, 121, 0),
  (1, 3, 93.0, 120.0, NULL, 41, 116, 0),
  (1, 4, 56.0, 80.0, NULL, 39, 111, 0),
  (1, 5, 46.0, 60.0, NULL, 44, 124, 0),
  (2, 1, 110.0, 120.0, NULL, 27, 53, 0),
  (2, 2, 83.0, 120.0, NULL, 46, 129, 0),
  (2, 3, 110.5, 120.0, NULL, 35, 98, 0),
  (2, 4, 70.0, 80.0, NULL, 21, 59, 0),
  (2, 5, 45.0, 60.0, NULL, 45, 107, 0),
  (2, 6, 55.0, 60.0, NULL, 11, 25, 0),
  (2, 7, 45.0, 60.0, NULL, 40, 113, 0),
  (3, 1, 108.0, 120.0, NULL, 19, 32, 0);

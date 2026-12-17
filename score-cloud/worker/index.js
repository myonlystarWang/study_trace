import {
  buildLogoutCookie,
  resolveAuth,
  rotateShareToken,
  setConfigValue,
  updatePin,
  verifyPinAndIssueToken
} from './auth.js';
import {
  buildAnalytics,
  buildCsvExport,
  createExam,
  createSubject,
  deleteExam,
  deleteSubject,
  listExams,
  listSubjects,
  updateExam,
  updateSubject,
  upsertSingleSubjectScore
} from './exams.js';
import { recognizeScoreScreenshot } from './ai-ocr.js';

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204 });
    }

    try {
      const auth = await resolveAuth(request, env);

      // 1. Auth endpoints
      if (pathname === '/api/auth/status' && request.method === 'GET') {
        return json({
          mode: auth.mode,
          student_name: auth.cfg.student_name,
          share_enabled: auth.cfg.share_enabled === '1',
          has_default_pin: auth.cfg.has_default_pin === '1'
        });
      }

      if (pathname === '/api/auth/login' && request.method === 'POST') {
        const body = await readJson(request);
        const result = await verifyPinAndIssueToken(body.pin, env, request);
        if (!result.ok) {
          return json({ error: result.error }, 401);
        }
        return json(
          {
            ok: true,
            mode: 'edit',
            token: result.token,
            student_name: result.cfg.student_name,
            has_default_pin: result.cfg.has_default_pin === '1'
          },
          200,
          { 'Set-Cookie': result.cookie }
        );
      }

      if (pathname === '/api/auth/logout' && request.method === 'POST') {
        return json({ ok: true }, 200, { 'Set-Cookie': buildLogoutCookie(request) });
      }

      // 2. Read endpoints require edit or readonly
      if (auth.mode === 'locked') {
        return json({ error: '需要输入家人编辑口令或使用有效的只读分享链接' }, 401);
      }

      if (pathname === '/api/bootstrap' && request.method === 'GET') {
        const subjects = await listSubjects(env.DB);
        const exams = await listExams(env.DB);
        const analytics = buildAnalytics(subjects, exams);
        return json({
          mode: auth.mode,
          student_name: auth.cfg.student_name,
          has_default_pin: auth.mode === 'edit' ? auth.cfg.has_default_pin === '1' : false,
          subjects,
          exams,
          ...analytics
        });
      }

      if (pathname === '/api/subjects' && request.method === 'GET') {
        return json(await listSubjects(env.DB));
      }

      if (pathname === '/api/exams' && request.method === 'GET') {
        return json(await listExams(env.DB));
      }

      if (pathname === '/api/analytics' && request.method === 'GET') {
        const subjects = await listSubjects(env.DB);
        const exams = await listExams(env.DB);
        return json(buildAnalytics(subjects, exams));
      }

      // 3. Write & management endpoints strictly require edit mode
      if (auth.mode !== 'edit') {
        return json({ error: '当前为只读分享模式，无法修改数据' }, 403);
      }

      // Exams CRUD + single-subject quick add/update
      if (pathname === '/api/exams' && request.method === 'POST') {
        const body = await readJson(request);
        const created = await createExam(env.DB, body);
        return json(created, 201);
      }

      const examScoreMatch = pathname.match(/^\/api\/exams\/(\d+)\/score$/);
      if (examScoreMatch && request.method === 'POST') {
        const body = await readJson(request);
        const updated = await upsertSingleSubjectScore(env.DB, Number(examScoreMatch[1]), body);
        if (!updated) return json({ error: '考试记录不存在' }, 404);
        return json(updated);
      }

      const examMatch = pathname.match(/^\/api\/exams\/(\d+)$/);
      if (examMatch && request.method === 'PUT') {
        const body = await readJson(request);
        const updated = await updateExam(env.DB, Number(examMatch[1]), body);
        if (!updated) return json({ error: '考试记录不存在' }, 404);
        return json(updated);
      }

      if (examMatch && request.method === 'DELETE') {
        const deleted = await deleteExam(env.DB, Number(examMatch[1]));
        if (!deleted) return json({ error: '考试记录不存在' }, 404);
        return json({ ok: true });
      }

      // Subjects CRUD
      if (pathname === '/api/subjects' && request.method === 'POST') {
        const body = await readJson(request);
        const created = await createSubject(env.DB, body);
        return json(created, 201);
      }

      const subMatch = pathname.match(/^\/api\/subjects\/(\d+)$/);
      if (subMatch && request.method === 'PUT') {
        const body = await readJson(request);
        const updated = await updateSubject(env.DB, Number(subMatch[1]), body);
        if (!updated) return json({ error: '科目不存在' }, 404);
        return json(updated);
      }

      if (subMatch && request.method === 'DELETE') {
        const deleted = await deleteSubject(env.DB, Number(subMatch[1]));
        if (!deleted) return json({ error: '科目不存在' }, 404);
        return json({ ok: true });
      }

      // Settings & Share management
      if (pathname === '/api/settings' && request.method === 'GET') {
        return json({
          student_name: auth.cfg.student_name,
          share_token: auth.cfg.share_token,
          share_enabled: auth.cfg.share_enabled === '1',
          has_default_pin: auth.cfg.has_default_pin === '1'
        });
      }

      if (pathname === '/api/settings' && request.method === 'PUT') {
        const body = await readJson(request);
        let newEditToken = null;
        if (body.student_name !== undefined) {
          const cleanName = String(body.student_name || '').trim() || '成长成绩单';
          await setConfigValue(env.DB, 'student_name', cleanName);
        }
        if (body.share_enabled !== undefined) {
          await setConfigValue(env.DB, 'share_enabled', body.share_enabled ? '1' : '0');
        }
        if (body.new_pin) {
          const pinRes = await updatePin(body.current_pin, body.new_pin, env);
          if (!pinRes.ok) return json({ error: pinRes.error }, 400);
          newEditToken = pinRes.token;
        }
        const refreshed = await resolveAuth(
          new Request(request.url, {
            headers: newEditToken ? { 'X-Edit-Token': newEditToken } : request.headers
          }),
          env
        );
        const headers = {};
        if (newEditToken) {
          const isHttps = url.protocol === 'https:';
          headers['Set-Cookie'] = `st_edit_token=${encodeURIComponent(newEditToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${isHttps ? '; Secure' : ''}`;
        }
        return json(
          {
            ok: true,
            token: newEditToken,
            student_name: refreshed.cfg.student_name,
            share_token: refreshed.cfg.share_token,
            share_enabled: refreshed.cfg.share_enabled === '1',
            has_default_pin: refreshed.cfg.has_default_pin === '1'
          },
          200,
          headers
        );
      }

      if (pathname === '/api/settings/rotate-share' && request.method === 'POST') {
        const shareToken = await rotateShareToken(env);
        return json({ ok: true, share_token: shareToken });
      }

      // AI OCR for 班级小管家 screenshots
      if (pathname === '/api/ocr/score-image' && request.method === 'POST') {
        const body = await readJson(request);
        const subjects = await listSubjects(env.DB);
        const result = await recognizeScoreScreenshot(env, body, subjects);
        return json(result, result.ok ? 200 : 200);
      }

      // Data Export
      if (pathname === '/api/export' && request.method === 'GET') {
        const format = url.searchParams.get('format') || 'json';
        const subjects = await listSubjects(env.DB);
        const exams = await listExams(env.DB);
        if (format === 'csv') {
          const csv = buildCsvExport(exams);
          return new Response(csv, {
            status: 200,
            headers: {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="scores-${new Date().toISOString().slice(0, 10)}.csv"`
            }
          });
        }
        return json(
          {
            exported_at: new Date().toISOString(),
            student_name: auth.cfg.student_name,
            subjects,
            exams
          },
          200,
          {
            'Content-Disposition': `attachment; filename="scores-${new Date().toISOString().slice(0, 10)}.json"`
          }
        );
      }

      return json({ error: 'API 路径不存在' }, 404);
    } catch (err) {
      return json({ error: err?.message || '服务器处理失败' }, 400);
    }
  }
};

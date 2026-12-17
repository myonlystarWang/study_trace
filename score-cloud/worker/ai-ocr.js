function decodeBase64ToBytes(dataUrlOrBase64) {
  const raw = String(dataUrlOrBase64 || '').trim();
  const commaIdx = raw.indexOf(',');
  const base64 = commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function extractJsonBlock(text) {
  if (!text || typeof text !== 'string') return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function recognizeScoreScreenshot(env, body, subjects = []) {
  if (!env.AI) {
    return {
      ok: false,
      error: '当前环境未启用 Cloudflare Workers AI，部署到云端后即可使用截图自动识别。'
    };
  }

  const imageData = body?.image_base64;
  if (!imageData) {
    return { ok: false, error: '未收到截图数据' };
  }

  const bytes = decodeBase64ToBytes(imageData);
  if (bytes.length > 6 * 1024 * 1024) {
    return { ok: false, error: '图片过大，请上传 6MB 以内的截图' };
  }

  const subjectNames = subjects.map((s) => s.name).join('、') || '语文、数学、英语、道法、历史、地理、生物';
  const prompt = `你是初中成绩单识别助手。用户上传了一张微信小程序“班级小管家”或其他成绩查询通知的截图。
请只输出一个合法 JSON 对象，不要包含任何多余解释文字。字段格式如下：
{
  "exam_title": "考试名称，没有则填空字符串",
  "exam_date": "YYYY-MM-DD，没有则填null",
  "single_score": null或数字（如果截图里只有“总分/得分”且看不出具体科目，把该数字填在这里）,
  "class_rank": null或整数（对应“班次/班排/班级排名”）,
  "grade_rank": null或整数（对应“校次/校排/年级排名”）,
  "items": [
    {
      "subject_name": "尽量匹配：${subjectNames}",
      "score": 数字,
      "full_score": null或数字,
      "class_rank": null或整数,
      "grade_rank": null或整数
    }
  ]
}
注意：
1. “序号”不是成绩也不是排名，忽略“序号”。
2. 如果截图只有“总分 108、校次 32、班次 19”但未写明科目，请把 single_score 设为 108，class_rank 设为 19，grade_rank 设为 32，items 留空数组。
3. 务必只输出纯 JSON。`;

  try {
    const response = await env.AI.run('@cf/meta/llama-3.2-11b-vision-instruct', {
      image: Array.from(bytes),
      prompt,
      max_tokens: 512
    });

    const rawText = typeof response === 'string' ? response : response?.response || response?.description || JSON.stringify(response);
    const parsed = extractJsonBlock(rawText);

    if (!parsed) {
      return {
        ok: false,
        error: '未能从截图中稳定提取 JSON，请手动核对录入',
        raw_text: rawText
      };
    }

    return {
      ok: true,
      data: {
        exam_title: parsed.exam_title || '',
        exam_date: parsed.exam_date || null,
        single_score: parsed.single_score ?? null,
        class_rank: parsed.class_rank ?? null,
        grade_rank: parsed.grade_rank ?? null,
        items: Array.isArray(parsed.items) ? parsed.items : []
      },
      raw_text: rawText
    };
  } catch (err) {
    return {
      ok: false,
      error: `AI 识图暂时不可用（${err?.message || '请稍后重试'}），可先手动输入。`
    };
  }
}

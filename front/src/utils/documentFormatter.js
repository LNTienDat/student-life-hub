const HEADING_RE = /^(?:#{1,3}\s+\S|(?:CHƯƠNG|Chương|PHẦN|Phần)\s+[IVXLCDM\d]+(?:\s*[:.\-–].*)?|(?:GIẢI ĐÁP|BÀI TẬP|PHỤ LỤC|TỔNG QUAN)\b.*)/;
const QUESTION_RE = /^(?:(?:Câu|Bài|Question|Ex)\s+\d+(?:[.:]|\s*[-–])|\d{1,3}[.)]\s+\S)/;
const ANSWER_RE = /^(?:Đáp án|Lời giải|Trả lời|Giải|Hướng dẫn|Kết quả|Output)\s*:/i;

function isCodeLine(line, prevWasCode = false) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^([ \t]{2,}|\t)\S/.test(line)) {
    if (!QUESTION_RE.test(trimmed) && !HEADING_RE.test(trimmed) && !ANSWER_RE.test(trimmed)) return true;
  }
  if (/^(?:def |class |import |from \S+ import |for .+ in .+:|while .+:|if .+:|elif .+:|else:|try:|except\b|finally:|return\b|print\(|>>>|\$?\s*pip\s+install|#\s*\S)/.test(trimmed)) {
    return true;
  }
  if (/^[a-zA-Z_][a-zA-Z0-9_,\s]*\s*=\s*[^=]/.test(trimmed) && !/[.!?]$/.test(trimmed)) {
    return true;
  }
  if (prevWasCode && /^[a-zA-Z_][a-zA-Z0-9_.]*\(/.test(trimmed)) return true;
  return false;
}

/**
 * Parse extracted document text into readable headings, questions, answers, code blocks, and prose paragraphs.
 */
export function parseDocumentBlocks(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block ```...```
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', content: codeLines.join('\n') });
      continue;
    }

    // 2. Chapter / section heading
    if (HEADING_RE.test(trimmed) && trimmed.length <= 160) {
      blocks.push({ type: 'heading', content: trimmed.replace(/^#{1,3}\s+/, '') });
      i++;
      continue;
    }

    // 3. Code block detection
    if (isCodeLine(raw, false)) {
      const codeLines = [raw];
      i++;
      while (i < lines.length) {
        const next = lines[i];
        if (!next.trim()) {
          // Include blank line only if immediately followed by another code line
          if (i + 1 < lines.length && isCodeLine(lines[i + 1], true)) {
            codeLines.push('');
            i++;
            continue;
          }
          break;
        }
        if (isCodeLine(next, true)) {
          codeLines.push(next);
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: 'code', content: codeLines.join('\n') });
      continue;
    }

    // 4. Question line/block
    if (QUESTION_RE.test(trimmed)) {
      const qLines = [trimmed];
      i++;
      while (i < lines.length) {
        const next = lines[i].trim();
        if (!next || HEADING_RE.test(next) || QUESTION_RE.test(next) || ANSWER_RE.test(next) || next.startsWith('```') || isCodeLine(lines[i], false)) {
          break;
        }
        qLines.push(next);
        i++;
      }
      blocks.push({ type: 'question', content: qLines.join(' ') });
      continue;
    }

    // 5. Answer block
    if (ANSWER_RE.test(trimmed)) {
      const aLines = [trimmed];
      i++;
      while (i < lines.length) {
        const next = lines[i].trim();
        if (!next || HEADING_RE.test(next) || QUESTION_RE.test(next) || ANSWER_RE.test(next) || next.startsWith('```') || isCodeLine(lines[i], false)) {
          break;
        }
        aLines.push(next);
        i++;
      }
      blocks.push({ type: 'answer', content: aLines.join(' ') });
      continue;
    }

    // 6. Regular prose paragraph
    const pLines = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next || HEADING_RE.test(next) || QUESTION_RE.test(next) || ANSWER_RE.test(next) || next.startsWith('```') || isCodeLine(lines[i], false)) {
        break;
      }
      pLines.push(next);
      i++;
    }
    blocks.push({ type: 'paragraph', content: pLines.join(' ') });
  }

  return blocks;
}

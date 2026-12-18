import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDocumentBlocks } from '../src/utils/documentFormatter.js';

test('parseDocumentBlocks structures headings, questions, answers, and indented Python code', () => {
  const sample = [
    'Chương 2: LẬP TRÌNH CĂN BẢN',
    '1. Kết quả đoạn mã vòng lặp dưới đây là gì?',
    'for i in range(3):',
    '    print(i)',
    'Đáp án: In ra 0, 1, 2',
    'trên ba dòng.',
    '',
    'Đây là phần giải thích thêm ở đoạn văn thông thường.',
  ].join('\n');

  const blocks = parseDocumentBlocks(sample);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['heading', 'question', 'code', 'answer', 'paragraph']
  );
  assert.equal(blocks[0].content, 'Chương 2: LẬP TRÌNH CĂN BẢN');
  assert.equal(blocks[2].content, 'for i in range(3):\n    print(i)');
  assert.equal(blocks[3].content, 'Đáp án: In ra 0, 1, 2 trên ba dòng.');
});

test('parseDocumentBlocks preserves fenced code blocks verbatim', () => {
  const md = [
    '## Hàm đệ quy',
    '```python',
    'def fact(n):',
    '    return 1 if n <= 1 else n * fact(n - 1)',
    '```',
  ].join('\n');
  const blocks = parseDocumentBlocks(md);
  assert.deepEqual(blocks.map((b) => b.type), ['heading', 'code']);
  assert.equal(blocks[0].content, 'Hàm đệ quy');
  assert.equal(blocks[1].content, 'def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)');
});

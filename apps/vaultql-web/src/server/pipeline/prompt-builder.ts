/**
 * VaultQL — LLM Prompt Builder
 *
 * Constructs the system + user messages for SQL generation.
 * Uses annotated DDL and few-shot examples from the schema adapter.
 */

import type { Message } from '@vaultql/forgeframe';
import type { FewShotExample } from './schema-adapter.js';

interface PromptInput {
  question: string;
  schema: string;
  role: string;
  fewShot?: FewShotExample[];
}

export function buildPrompt(input: PromptInput): { system: string; messages: Message[] } {
  const parts = [
    'You are a SQL assistant for a credit union database running SQLite.',
    'Generate ONLY a single SELECT statement. No explanations, no markdown, no comments.',
    'Do not wrap the SQL in code fences or backticks.',
    `The user has role: ${input.role}.`,
    '',
    'Database schema:',
    input.schema,
  ];

  if (input.fewShot && input.fewShot.length > 0) {
    parts.push('', 'Examples:');
    for (const ex of input.fewShot) {
      parts.push(`Q: ${ex.question}`, `A: ${ex.sql}`, '');
    }
  }

  const system = parts.join('\n');

  const messages: Message[] = [
    { role: 'user', content: input.question },
  ];

  return { system, messages };
}

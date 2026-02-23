/**
 * VaultQL — LLM Prompt Builder
 *
 * Constructs the system + user messages for SQL generation.
 */

import type { Message } from '@vaultql/forgeframe';

interface PromptInput {
  question: string;
  schema: string;
  role: string;
}

export function buildPrompt(input: PromptInput): { system: string; messages: Message[] } {
  const system = [
    'You are a SQL assistant for a credit union database.',
    'Generate ONLY a single SELECT statement. No explanations, no markdown, no comments.',
    'Do not wrap the SQL in code fences or backticks.',
    `The user has role: ${input.role}.`,
    '',
    'Database schema:',
    input.schema,
  ].join('\n');

  const messages: Message[] = [
    { role: 'user', content: input.question },
  ];

  return { system, messages };
}

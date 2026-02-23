/**
 * @vaultql/forgeframe — Moonshot (Kimi K2) Provider
 *
 * OpenAI-compatible subclass defaulting to Moonshot's API.
 */

import { EventEmitter } from 'events';
import type { Message, SendMessageOptions, KeyStore, Logger } from '../types.js';
import { OpenAIProvider } from './openai.js';

export class MoonshotProvider extends OpenAIProvider {
  constructor(opts: { keyStore?: KeyStore; baseUrl?: string; logger?: Logger } = {}) {
    super({
      keyStore: opts.keyStore,
      baseUrl: opts.baseUrl || 'https://api.moonshot.cn',
      keyName: 'moonshot',
      name: 'Moonshot (Kimi K2)',
      logger: opts.logger,
    });
  }

  override get type(): string { return 'moonshot'; }

  override sendMessage(messages: Message[], options: SendMessageOptions = {}): EventEmitter {
    return super.sendMessage(messages, { model: 'kimi-k2', ...options });
  }
}

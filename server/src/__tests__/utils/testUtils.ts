/**
 * Simple test utilities and mocks
 */

export const testFixtures = {
  validToken: 'test-token-12345',
  validPassword: 'test-password',
  testGatewayUrl: 'ws://localhost:18789',
  testHttpUrl: 'http://localhost:18789',

  sampleMessage: {
    role: 'user' as const,
    content: 'Hello, AI!',
  },

  sampleToolCall: {
    id: 'call_123',
    type: 'function' as const,
    function: {
      name: 'test_tool',
      arguments: '{"arg1": "value1"}',
    },
  },

  sampleChatCompletion: {
    id: 'chat_123',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant' as const,
          content: 'Hello! How can I help you?',
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 10,
      completion_tokens: 20,
      total_tokens: 30,
    },
  },
};

/**
 * Simple delay helper
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
